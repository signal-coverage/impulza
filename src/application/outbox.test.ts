import { describe, expect, it, vi } from "vitest";
import { createFakeMessenger } from "@/src/adapters/memory/fakes";
import type { MemoryData } from "@/src/adapters/memory/store";
import { sendToBusiness } from "@/src/application/outbox";
import {
  business,
  hoursAgo,
  inbound,
  message,
  outreach,
} from "@/src/application/testFixtures";
import { NotConfiguredError } from "@/src/ports/errors";
import type { Messenger } from "@/src/ports/messenger";

const template = {
  kind: "TEMPLATE" as const,
  params: ["La Espiga"] as [string],
};
const text = { kind: "TEXT" as const, body: "Hola, le escribo." };
const target = business("b1");

describe("sendToBusiness", () => {
  it("sends the template and records it", async () => {
    const deps = outreach({ businesses: [target] });
    const result = await sendToBusiness(deps, target, template, "SYSTEM");

    expect(result).toEqual({ ok: true, externalId: expect.any(String) });
    expect(deps.messenger.sent).toEqual([
      {
        to: "+5491123456789",
        kind: "TEMPLATE",
        template: "impulza_presentacion_zoe",
        params: template.params,
      },
    ]);
    const [recorded] = await deps.store.listMessages();
    expect(recorded).toMatchObject({
      businessId: "b1",
      direction: "OUT",
      author: "SYSTEM",
      kind: "TEMPLATE",
      purpose: "FIRST",
      status: "SENT",
      externalId: result.ok && result.externalId,
    });
    expect(recorded).not.toHaveProperty("test");
    expect(recorded.body).toContain("¿Te gustaría que te mostremos");
    // The name comes from Maps, and Maps content is not stored.
    expect(recorded.body).not.toContain("La Espiga");
  });

  it("records the message as SENDING before calling", async () => {
    const seen: string[] = [];
    const deps = outreach({ businesses: [target] });
    deps.messenger = createFakeMessenger(async () => {
      seen.push(...(await deps.store.listMessages()).map((m) => m.status));
      return { ok: true, externalId: "wamid.1" };
    });
    await sendToBusiness(deps, target, template, "SYSTEM");
    expect(seen).toEqual(["SENDING"]);
  });

  it("sends nothing while paused", async () => {
    const deps = outreach({
      businesses: [target],
      settings: { paused: true },
    });
    expect(await sendToBusiness(deps, target, template, "SYSTEM")).toEqual({
      ok: false,
      reason: "PAUSED",
    });
    expect(deps.messenger.sent).toEqual([]);
    expect(await deps.store.listMessages()).toEqual([]);
  });

  it("never sends to an opted-out number", async () => {
    const deps = outreach({
      businesses: [target],
      optOuts: [{ phone: target.phone!, createdAt: hoursAgo(1) }],
      messages: [inbound("b1", hoursAgo(1))],
    });
    for (const msg of [template, text]) {
      expect(await sendToBusiness(deps, target, msg, "OWNER")).toEqual({
        ok: false,
        reason: "OPTED_OUT",
      });
    }
    expect(deps.messenger.sent).toEqual([]);
  });

  it("redirects every send to the test recipient", async () => {
    const deps = outreach({
      businesses: [target],
      messages: [inbound("b1", hoursAgo(1))],
      settings: { testRecipient: "+5491100000000" },
    });
    await sendToBusiness(deps, target, template, "SYSTEM");
    await sendToBusiness(deps, target, text, "OWNER");
    expect(deps.messenger.sent.map((s) => s.to)).toEqual([
      "+5491100000000",
      "+5491100000000",
    ]);
    // Kept, so the business is never written to as if it had received it.
    const [sent] = await deps.store.listMessages({ kind: "TEMPLATE" });
    expect(sent.test).toBe(true);
  });

  it("sends the template chosen in Settings and keeps its text", async () => {
    const deps = outreach({
      businesses: [target],
      settings: {
        templates: {
          FIRST: { name: "otra", language: "es", text: "Otra para {{1}}." },
        },
      },
    });
    await sendToBusiness(deps, target, template, "SYSTEM");
    expect(deps.messenger.sent).toEqual([
      expect.objectContaining({ template: "otra" }),
    ]);
    const [recorded] = await deps.store.listMessages();
    expect(recorded.body).toBe("Otra para [nombre del negocio].");
  });

  it.each(["SENT", "SENDING"] as const)(
    "never sends a second first message after one in %s",
    async (status) => {
      const deps = outreach({
        businesses: [target],
        messages: [message("b1", { status })],
      });
      expect(await sendToBusiness(deps, target, template, "SYSTEM")).toEqual({
        ok: false,
        reason: "ALREADY_SENT",
      });
      expect(deps.messenger.sent).toEqual([]);
    },
  );

  it("sends only one first message when called twice at once", async () => {
    const deps = outreach({ businesses: [target] });
    const results = await Promise.all([
      sendToBusiness(deps, target, template, "SYSTEM"),
      sendToBusiness(deps, target, template, "SYSTEM"),
    ]);
    expect(deps.messenger.sent).toHaveLength(1);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it("can retry a first message that was refused", async () => {
    const deps = outreach({ businesses: [target] });
    const working = deps.messenger;
    deps.messenger = createFakeMessenger(() => ({
      ok: false,
      reason: "TRANSIENT",
    }));
    expect(await sendToBusiness(deps, target, template, "SYSTEM")).toEqual({
      ok: false,
      reason: "TRANSIENT",
    });
    expect((await deps.store.listMessages())[0].status).toBe("FAILED");

    deps.messenger = working;
    expect(
      (await sendToBusiness(deps, target, template, "SYSTEM")).ok,
    ).toBe(true);
  });

  it("leaves a send with an unknown outcome as SENDING, never retried", async () => {
    const deps = outreach({ businesses: [target] });
    const timingOut = createFakeMessenger(() => {
      throw new Error("timeout");
    });
    deps.messenger = timingOut;

    expect(await sendToBusiness(deps, target, template, "SYSTEM")).toEqual({
      ok: false,
      reason: "TRANSIENT",
    });
    expect((await deps.store.listMessages())[0].status).toBe("SENDING");
    expect(await sendToBusiness(deps, target, template, "SYSTEM")).toEqual({
      ok: false,
      reason: "ALREADY_SENT",
    });
    expect(timingOut.sent).toHaveLength(1);
  });

  it("does not burn the number when WhatsApp is not configured", async () => {
    const deps = outreach({ businesses: [target] });
    const missing: Messenger = {
      ...deps.messenger,
      sendTemplate: async () => {
        throw new NotConfiguredError("WhatsApp Cloud API");
      },
    };
    await expect(
      sendToBusiness(
        { ...deps, messenger: missing },
        target,
        template,
        "SYSTEM",
      ),
    ).rejects.toThrow(NotConfiguredError);
    expect((await deps.store.listMessages())[0].status).toBe("FAILED");
    expect(
      (await sendToBusiness(deps, target, template, "SYSTEM")).ok,
    ).toBe(true);
  });

  it("sends free text within 24 hours of the client's last message", async () => {
    const deps = outreach({
      businesses: [target],
      messages: [inbound("b1", hoursAgo(23))],
    });
    expect((await sendToBusiness(deps, target, text, "OWNER")).ok).toBe(true);
    expect(deps.messenger.sent).toEqual([
      { to: "+5491123456789", kind: "TEXT", body: "Hola, le escribo." },
    ]);
    expect((await deps.store.listMessages()).at(-1)).toMatchObject({
      author: "OWNER",
      kind: "TEXT",
      body: "Hola, le escribo.",
      status: "SENT",
    });
  });

  it.each([
    ["the last client message is older than 24 hours", [hoursAgo(25)]],
    ["the client never wrote", []],
  ])("refuses free text when %s", async (_, replies) => {
    const deps = outreach({
      businesses: [target],
      messages: replies.map((at) => inbound("b1", at)),
    });
    expect(await sendToBusiness(deps, target, text, "OWNER")).toEqual({
      ok: false,
      reason: "WINDOW_CLOSED",
    });
    expect(deps.messenger.sent).toEqual([]);
  });

  it("refuses a business without a phone", async () => {
    const noPhone = business("b1", { phone: null });
    const deps = outreach({ businesses: [noPhone] });
    expect(await sendToBusiness(deps, noPhone, template, "SYSTEM")).toEqual({
      ok: false,
      reason: "REJECTED",
    });
  });
});

const days = (n: number) => hoursAgo(n * 24);

describe("a follow-up", () => {
  const followUp = { ...template, purpose: "FOLLOW_UP" as const };
  const contacted = business("b1", { state: "CONTACTED" });
  const first = message("b1", { createdAt: days(5) });
  const setup = (data: MemoryData = {}) =>
    outreach({
      businesses: [contacted],
      messages: [first],
      ...data,
      settings: { followUpEnabled: true, ...data.settings },
    });
  const send = (deps: ReturnType<typeof setup>) =>
    sendToBusiness(deps, contacted, followUp, "SYSTEM");

  it("sends the follow-up template once in the business's life", async () => {
    const deps = setup();
    expect((await send(deps)).ok).toBe(true);
    expect(deps.messenger.sent).toEqual([
      expect.objectContaining({ template: "impulza_seguimiento" }),
    ]);
    const sent = (await deps.store.listMessages()).at(-1)!;
    expect(sent).toMatchObject({ purpose: "FOLLOW_UP", status: "SENT" });
    expect(sent.body).toContain("Hace unos días te escribimos");
    expect(sent.body).toContain("[nombre del negocio]");

    expect(await send(deps)).toEqual({ ok: false, reason: "NOT_DUE" });
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it.each([
    ["is off", { settings: { followUpEnabled: false } }, "NOT_DUE"],
    ["is paused", { settings: { paused: true } }, "PAUSED"],
    [
      "goes to an opted-out number",
      { optOuts: [{ phone: contacted.phone!, createdAt: days(1) }] },
      "OPTED_OUT",
    ],
    [
      "answers a client who wrote",
      { messages: [first, inbound("b1", days(2))] },
      "NOT_DUE",
    ],
  ] as const)("is not sent when it %s", async (_, data, reason) => {
    const deps = setup(data as MemoryData);
    expect(await send(deps)).toEqual({ ok: false, reason });
    expect(deps.messenger.sent).toEqual([]);
  });

  it("goes to the test recipient when there is one", async () => {
    const deps = setup({ settings: { testRecipient: "+5491100000000" } });
    await send(deps);
    expect(deps.messenger.sent[0].to).toBe("+5491100000000");
  });

  it("is sent once when called twice at once", async () => {
    const deps = setup();
    const results = await Promise.all([send(deps), send(deps)]);
    expect(deps.messenger.sent).toHaveLength(1);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it.each([
    ["the daily cap", { dailyCap: 2 }, [message("x"), message("y")]],
    [
      "its share of the cap",
      { dailyCap: 4 },
      [
        message("x", { purpose: "FOLLOW_UP" }),
        message("y", { purpose: "FOLLOW_UP" }),
      ],
    ],
  ])("stops at %s", async (_, settings, today) => {
    const deps = setup({ messages: [first, ...today], settings });
    expect(await send(deps)).toEqual({ ok: false, reason: "CAP_REACHED" });
    expect(deps.messenger.sent).toEqual([]);
  });

  it("is never retried once its outcome is unknown", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const deps = setup();
    deps.messenger = createFakeMessenger(() => {
      throw new Error("timeout");
    });
    await send(deps);
    expect(await send(deps)).toEqual({ ok: false, reason: "NOT_DUE" });
    expect(deps.messenger.sent).toHaveLength(1);
  });
});

describe("resuming a chat", () => {
  const resume = { ...template, purpose: "RESUME" as const };
  const replied = business("b1", { state: "REPLIED" });
  const history = [
    message("b1", { createdAt: days(6) }),
    inbound("b1", days(3)),
  ];
  const setup = (data: MemoryData = {}) =>
    outreach({ businesses: [replied], messages: history, ...data });
  const send = (deps: ReturnType<typeof setup>) =>
    sendToBusiness(deps, replied, resume, "OWNER");

  it("sends the resume template once per quiet period", async () => {
    const deps = setup();
    expect((await send(deps)).ok).toBe(true);
    expect(deps.messenger.sent).toEqual([
      expect.objectContaining({ template: "impulza_retomar_charla" }),
    ]);
    const sent = (await deps.store.listMessages()).at(-1)!;
    expect(sent).toMatchObject({ purpose: "RESUME", author: "OWNER" });
    expect(sent.body).toContain("Quedamos a mitad de camino");

    expect(await send(deps)).toEqual({ ok: false, reason: "ALREADY_SENT" });
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it.each([
    ["while paused", { settings: { paused: true } }, "PAUSED"],
    [
      "to an opted-out number",
      { optOuts: [{ phone: replied.phone!, createdAt: days(1) }] },
      "OPTED_OUT",
    ],
    [
      "inside the 24 hour window",
      { messages: [history[0], inbound("b1", hoursAgo(2))] },
      "NOT_DUE",
    ],
    ["over the daily cap", { settings: { dailyCap: 1 } }, "CAP_REACHED"],
  ] as const)("is refused %s", async (_, data, reason) => {
    const deps = setup({
      // One template already left today.
      messages: [...history, message("other")],
      ...(data as MemoryData),
    });
    expect(await send(deps)).toEqual({ ok: false, reason });
    expect(deps.messenger.sent).toEqual([]);
  });

  it("goes to the test recipient when there is one", async () => {
    const deps = setup({ settings: { testRecipient: "+5491100000000" } });
    await send(deps);
    expect(deps.messenger.sent[0].to).toBe("+5491100000000");
  });

  it("is sent once when pressed twice at once", async () => {
    const deps = setup();
    await Promise.all([send(deps), send(deps)]);
    expect(deps.messenger.sent).toHaveLength(1);
  });

  // A claim left by a send that never confirmed must not block for good.
  it("can be sent again in the next quiet period", async () => {
    const deps = setup({
      messages: [
        history[0],
        message("b1", {
          purpose: "RESUME",
          status: "SENDING",
          externalId: `claim:resume:b1:${days(5).getTime()}`,
          createdAt: days(4),
        }),
        inbound("b1", days(3)),
      ],
    });
    expect((await send(deps)).ok).toBe(true);
  });
});

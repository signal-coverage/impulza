import { describe, expect, it } from "vitest";
import { createFakeMessenger } from "@/src/adapters/memory/fakes";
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
  params: ["La Espiga", "Vimos que no tiene sitio web."] as [string, string],
};
const text = { kind: "TEXT" as const, body: "Hola, le escribo." };
const target = business("b1");

describe("sendToBusiness", () => {
  it("sends the template and records it", async () => {
    const deps = outreach({ businesses: [target] });
    const result = await sendToBusiness(deps, target, template, "SYSTEM");

    expect(result).toEqual({ ok: true, externalId: expect.any(String) });
    expect(deps.messenger.sent).toEqual([
      { to: "+5491123456789", kind: "TEMPLATE", params: template.params },
    ]);
    const [recorded] = await deps.store.listMessages();
    expect(recorded).toMatchObject({
      businessId: "b1",
      direction: "OUT",
      author: "SYSTEM",
      kind: "TEMPLATE",
      status: "SENT",
      externalId: result.ok && result.externalId,
    });
    expect(recorded.body).toContain("Vimos que no tiene sitio web.");
    expect(recorded.body).toContain("BAJA");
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

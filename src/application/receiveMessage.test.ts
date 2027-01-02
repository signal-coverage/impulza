import { describe, expect, it, vi } from "vitest";
import { fixedClock } from "@/src/adapters/memory/fakes";
import { receiveMessage } from "@/src/application/receiveMessage";
import { farewellMessage } from "@/src/domain/farewell";
import { EMAIL_QUESTION } from "@/src/domain/payerEmail";
import {
  business,
  hoursAgo,
  message,
  NOW,
  outreach,
} from "@/src/application/testFixtures";
import type { OwnerAlert } from "@/src/application/ownerAlerts";
import type { BusinessState } from "@/src/domain/types";

const from = "5491123456789";
const text = (body: string, externalId = "wamid.in.1") => ({
  from,
  externalId,
  kind: "TEXT" as const,
  body,
});

const setup = (state: BusinessState = "CONTACTED", handoff = false) =>
  outreach({ businesses: [business("b1", { state, handoff })] });

const stateOf = async (deps: ReturnType<typeof outreach>, id = "b1") =>
  (await deps.store.getBusiness(id))?.state;

describe("a no to our email question", () => {
  const asked = () =>
    outreach({
      businesses: [business("b1", { state: "PREVIEW_SENT" })],
      messages: [
        message("b1", {
          author: "AGENT",
          kind: "TEXT",
          body: EMAIL_QUESTION,
        }),
      ],
    });

  it.each(["no", "No, gracias"])("does not opt out: %j", async (body) => {
    const deps = asked();
    expect(await receiveMessage(deps, text(body))).toMatchObject({
      reply: true,
    });
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(false);
    expect(await stateOf(deps)).toBe("PREVIEW_SENT");
  });

  it("opts out when repeated", async () => {
    const deps = asked();
    await receiveMessage(deps, text("no"));
    await receiveMessage(deps, text("no", "wamid.in.2"));
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(true);
    expect(await stateOf(deps)).toBe("OPTED_OUT");
  });

  it.each(["baja", "no me interesa", "no me escriban más"])(
    "still opts out on %j",
    async (body) => {
      const deps = asked();
      await receiveMessage(deps, text(body));
      expect(await deps.store.isOptedOut("+5491123456789")).toBe(true);
    },
  );
});

describe("receiveMessage", () => {
  it.each(["CONTACTED", "LOST"] as const)(
    "moves a %s business to REPLIED and records the message",
    async (state) => {
      const deps = setup(state);
      const result = await receiveMessage(deps, text("Hola, me interesa"));
      const [saved] = await deps.store.listMessages();

      expect(result).toEqual({
        businessId: "b1",
        messageId: saved.id,
        reply: true,
      });
      expect(saved).toMatchObject({
        direction: "IN",
        author: "CLIENT",
        kind: "TEXT",
        status: "RECEIVED",
        body: "Hola, me interesa",
        externalId: "wamid.in.1",
        createdAt: NOW,
      });
      expect(await stateOf(deps)).toBe("REPLIED");
    },
  );

  it.each(["REPLIED", "PREVIEW_SENT", "PAID"] as const)(
    "keeps a %s business where it is",
    async (state) => {
      const deps = setup(state);
      await receiveMessage(deps, text("Gracias"));
      expect(await stateOf(deps)).toBe(state);
    },
  );

  it("returns null when the same message is delivered again", async () => {
    const deps = setup();
    await receiveMessage(deps, text("Hola"));
    expect(await receiveMessage(deps, text("Hola"))).toBeNull();
    expect(await deps.store.listMessages()).toHaveLength(1);
  });

  it("accepts only one of two simultaneous deliveries", async () => {
    const deps = setup();
    const results = await Promise.all([
      receiveMessage(deps, text("Hola")),
      receiveMessage(deps, text("Hola")),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await deps.store.listMessages()).toHaveLength(1);
  });

  it("adds a number it does not know as a client who wrote first", async () => {
    const deps = setup();
    const result = await receiveMessage(deps, {
      ...text("Hola"),
      from: "5491100000009",
    });
    expect(result).toMatchObject({ reply: true });
    expect(result?.businessId).not.toBe("b1");
    expect(await deps.store.listBusinesses()).toHaveLength(2);
  });

  it("opts out on an opt-out phrase and asks for no reply", async () => {
    const deps = setup();
    expect(await receiveMessage(deps, text("BAJA"))).toMatchObject({
      reply: false,
    });
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(true);
    expect(await stateOf(deps)).toBe("OPTED_OUT");
    // The farewell alone.
    expect(deps.messenger.sent).toMatchObject([
      { body: farewellMessage(undefined) },
    ]);
  });

  it("remembers the opt-out of a number that is not a business", async () => {
    const deps = setup();
    await receiveMessage(deps, { ...text("no"), from: "5491100000009" });
    expect(await deps.store.isOptedOut("+5491100000009")).toBe(true);
  });

  it("opts out a paid client without moving the sale back", async () => {
    const deps = setup("PAID");
    await receiveMessage(deps, text("No me escriban más"));
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(true);
    expect(await stateOf(deps)).toBe("PAID");
  });

  it("does not take a sentence containing no as an opt-out", async () => {
    const deps = setup();
    expect(await receiveMessage(deps, text("no tengo web"))).toMatchObject({
      reply: true,
    });
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(false);
  });

  it("asks for a reply when they write again after opting out", async () => {
    const deps = setup();
    await receiveMessage(deps, text("BAJA"));
    expect(
      await receiveMessage(deps, text("Hola", "wamid.in.2")),
    ).toMatchObject({ reply: true });
    expect(await stateOf(deps)).toBe("OPTED_OUT");
  });

  it("asks for no reply while the owner has the chat", async () => {
    const deps = setup("REPLIED", true);
    expect(await receiveMessage(deps, text("Hola"))).toMatchObject({
      reply: false,
    });
  });

  it("keeps the media id and caption of an image", async () => {
    const deps = setup();
    await receiveMessage(deps, {
      ...text("no"),
      kind: "IMAGE",
      mediaId: "media-1",
    });
    expect((await deps.store.listMessages())[0]).toMatchObject({
      kind: "IMAGE",
      body: "no",
      mediaId: "media-1",
    });
    // A captioned photo is not a message that only opts out.
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(false);
  });

  it.each([
    [hoursAgo(30), hoursAgo(30)],
    [new Date("2027-01-05T00:00:00Z"), NOW],
  ])("dates the message by when it was sent: %s", async (sentAt, expected) => {
    const deps = setup();
    await receiveMessage(deps, { ...text("Hola"), sentAt });
    expect((await deps.store.listMessages())[0].createdAt).toEqual(expected);
  });

  it("records the contact of a reply to a send that never confirmed", async () => {
    const deps = outreach({
      businesses: [business("b1")],
      messages: [message("b1", { status: "SENDING", createdAt: hoursAgo(2) })],
    });
    await receiveMessage(deps, text("Hola"));
    expect(await deps.store.getBusiness("b1")).toMatchObject({
      state: "REPLIED",
      contactedAt: hoursAgo(2),
    });
  });

  describe("in a test run", () => {
    const testRun = () =>
      outreach({
        settings: { testRecipient: "+5491100000000" },
        businesses: [
          business("b1", { state: "CONTACTED" }),
          business("b2", {
            state: "CONTACTED",
            phone: "+5491100000002",
          }),
        ],
        messages: [
          message("b1", { createdAt: hoursAgo(2) }),
          message("b2", { createdAt: hoursAgo(1) }),
          message("b1", { status: "FAILED", createdAt: hoursAgo(0.5) }),
        ],
      });
    const fromOwner = (body: string) => ({
      ...text(body),
      from: "5491100000000",
    });

    it("answers as the business messaged most recently", async () => {
      const deps = testRun();
      expect(await receiveMessage(deps, fromOwner("Hola"))).toMatchObject({
        businessId: "b2",
        reply: true,
      });
      expect(await stateOf(deps, "b2")).toBe("REPLIED");
    });

    it("marks what the test recipient wrote as test traffic", async () => {
      const deps = testRun();
      await receiveMessage(deps, fromOwner("Hola"));
      await receiveMessage(deps, {
        ...text("Hola", "wamid.in.2"),
        from: "5491100000002",
      });
      const incoming = await deps.store.listMessages({ direction: "IN" });
      expect(incoming.map((m) => m.test)).toEqual([true, undefined]);
    });

    it("opts that business out", async () => {
      const deps = testRun();
      await receiveMessage(deps, fromOwner("BAJA"));
      expect(await deps.store.isOptedOut("+5491100000002")).toBe(true);
      expect(await stateOf(deps, "b2")).toBe("OPTED_OUT");
    });
  });
});

describe("a request to delete personal data", () => {
  const ASKS = "Quiero que borren mis datos";

  function flagged(state: BusinessState = "REPLIED", handoff = false) {
    const raised: OwnerAlert[] = [];
    const send = vi.fn(async (alert: OwnerAlert) => {
      raised.push(alert);
    });
    const deps = { ...setup(state, handoff), alerts: { send } };
    const chat = async () => (await deps.store.getBusiness("b1"))!;
    return { deps, raised, chat };
  }
  const alert = { kind: "DELETION_REQUEST", businessId: "b1" };

  it("leaves the chat to the owner and tells them, with no AI answer", async () => {
    const { deps, raised, chat } = flagged();
    const received = await receiveMessage(deps, text(ASKS));
    expect(received?.reply).toBe(false);
    expect((await chat()).handoff).toBe(true);
    expect((await chat()).state).toBe("REPLIED");
    expect(raised).toEqual([alert]);
  });

  it("is read from a photo caption too", async () => {
    const { deps, raised } = flagged();
    await receiveMessage(deps, { ...text(ASKS), kind: "IMAGE" });
    expect(raised).toEqual([alert]);
  });

  it.each([
    ["a chat already handed off", "REPLIED", true],
    ["a number that opted out", "OPTED_OUT", false],
  ] as const)("tells the owner from %s", async (_, state, handoff) => {
    const { deps, raised, chat } = flagged(state, handoff);
    await receiveMessage(deps, text(ASKS));
    expect((await chat()).handoff).toBe(true);
    expect(raised).toEqual([alert]);
  });

  it("tells them once a day however often it is repeated", async () => {
    const { deps, raised } = flagged();
    await receiveMessage(deps, text(ASKS, "a"));
    await receiveMessage(deps, text("borrá mis datos", "b"));
    expect(raised).toEqual([alert]);

    const later = {
      ...deps,
      clock: fixedClock(new Date(+NOW + 25 * 3_600_000)),
    };
    await receiveMessage(later, text(ASKS, "c"));
    expect(raised).toEqual([alert, alert]);
  });

  it("is not repeated when the same message is delivered again", async () => {
    const { deps, raised } = flagged();
    await receiveMessage(deps, text(ASKS));
    await receiveMessage(deps, text(ASKS));
    expect(raised).toEqual([alert]);
  });

  // The message never reaches the classifier, so an opt-out in it counts here.
  it("also opts out a number that asks not to be written to", async () => {
    const { deps, chat } = flagged();
    await receiveMessage(deps, text("Borren mis datos y no me escriban más"));
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(true);
    expect((await chat()).state).toBe("OPTED_OUT");
  });

  it("does not opt out over the same words with no deletion request", async () => {
    const { deps, raised } = flagged();
    const received = await receiveMessage(
      deps,
      text("no me manden mensajes de noche, escríbanme de día"),
    );
    expect(received?.reply).toBe(true);
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(false);
    expect(raised).toEqual([]);
  });

  it("works with no email set up", async () => {
    const deps = setup("REPLIED");
    const received = await receiveMessage(deps, text(ASKS));
    expect(received?.reply).toBe(false);
    expect((await deps.store.getBusiness("b1"))!.handoff).toBe(true);
  });
});

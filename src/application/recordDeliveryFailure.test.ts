import { describe, expect, it } from "vitest";
import { recordDeliveryFailure } from "@/src/application/recordDeliveryFailure";
import {
  business,
  hoursAgo,
  message,
  outreach,
} from "@/src/application/testFixtures";

const setup = (testRecipient: string | null = null) =>
  outreach({
    settings: { testRecipient },
    businesses: [
      business("b1", { state: "CONTACTED", contactedAt: hoursAgo(1) }),
    ],
    messages: [message("b1", { externalId: "wamid.1" })],
  });

const failure = {
  externalId: "wamid.1",
  recipient: "5491123456789",
  reason: "NOT_ON_WHATSAPP" as const,
};

const read = async (deps: ReturnType<typeof setup>) => ({
  business: await deps.store.getBusiness("b1"),
  message: (await deps.store.listMessages())[0],
});

describe("recordDeliveryFailure", () => {
  it("marks a number that is not on WhatsApp as UNREACHABLE", async () => {
    const deps = setup();
    await recordDeliveryFailure(deps, failure);
    const after = await read(deps);
    expect(after.message.status).toBe("FAILED");
    expect(after.business).toMatchObject({
      state: "UNREACHABLE",
      contactedAt: null,
    });
  });

  it("only marks the message for another failure", async () => {
    const deps = setup();
    await recordDeliveryFailure(deps, { ...failure, reason: "OTHER" });
    const after = await read(deps);
    expect(after.message.status).toBe("FAILED");
    expect(after.business?.state).toBe("CONTACTED");
  });

  it("does not blame the business for a test number", async () => {
    const deps = setup("+5491100000000");
    await recordDeliveryFailure(deps, {
      ...failure,
      recipient: "5491100000000",
    });
    expect((await read(deps)).business?.state).toBe("CONTACTED");
  });

  it("ignores a message it does not know", async () => {
    const deps = setup();
    await recordDeliveryFailure(deps, { ...failure, externalId: "other" });
    expect((await read(deps)).business?.state).toBe("CONTACTED");
  });
});

describe("a reply or delivery that fails after WhatsApp accepted it", () => {
  it.each(["OTHER", "NOT_ON_WHATSAPP"] as const)(
    "puts the chat in the owner's hands (%s)",
    async (reason) => {
      const deps = outreach({
        businesses: [business("b1", { state: "DELIVERED" })],
        messages: [message("b1", { kind: "TEXT", externalId: "wamid.1" })],
      });
      await recordDeliveryFailure(deps, { ...failure, reason });
      expect((await deps.store.getBusiness("b1"))?.handoff).toBe(true);
    },
  );

  it("leaves a failed first message to the pipeline", async () => {
    const deps = setup();
    await recordDeliveryFailure(deps, { ...failure, reason: "OTHER" });
    expect((await read(deps)).business?.handoff).toBe(false);
  });
});

describe("a follow-up or resume that fails after WhatsApp accepted it", () => {
  const sent = (purpose: "FOLLOW_UP" | "RESUME") =>
    outreach({
      businesses: [
        business("b1", { state: "CONTACTED", contactedAt: hoursAgo(99) }),
      ],
      messages: [message("b1", { externalId: "wamid.1", purpose })],
    });

  // The first message did arrive: the business was reached.
  it("leaves the business as it is after a follow-up", async () => {
    const deps = sent("FOLLOW_UP");
    await recordDeliveryFailure(deps, failure);
    expect((await read(deps)).message.status).toBe("FAILED");
    expect((await read(deps)).business).toMatchObject({
      state: "CONTACTED",
      contactedAt: hoursAgo(99),
      handoff: false,
    });
  });

  it("tells the owner, who asked for the resume", async () => {
    const deps = sent("RESUME");
    await recordDeliveryFailure(deps, failure);
    expect((await read(deps)).business).toMatchObject({
      state: "CONTACTED",
      handoff: true,
    });
  });
});

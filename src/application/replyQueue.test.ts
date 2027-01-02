import { describe, expect, it, vi } from "vitest";
import { enqueuePending, pendingReply } from "@/src/application/replyQueue";
import {
  business,
  hoursAgo,
  inbound,
  message,
  outreach,
} from "@/src/application/testFixtures";
import type { Message, Order } from "@/src/domain/types";

const jobs = () => ({
  inboundMessage: vi.fn(async () => {}),
  deliverOrder: vi.fn(async () => {}),
});

const waiting = (
  businessId: string,
  id: string,
  hours = 1,
  overrides: Partial<Message> = {},
): Message => ({
  ...inbound(businessId, hoursAgo(hours)),
  id,
  externalId: `wamid.${id}`,
  ...overrides,
});

const order = (id: string, businessId: string, status: Order["status"]) =>
  ({ id, businessId, status, createdAt: hoursAgo(1) }) as Order;

describe("pendingReply", () => {
  it("finds an unanswered message again", async () => {
    const { store } = outreach({
      businesses: [business("b1", { state: "REPLIED" })],
      messages: [waiting("b1", "in1")],
    });
    expect(await pendingReply(store, "wamid.in1")).toEqual({
      businessId: "b1",
      messageId: "in1",
    });
  });

  // Whatever was waiting when they opted out was closed then.
  it("finds what an opted-out client wrote on their own", async () => {
    const { store } = outreach({
      businesses: [business("b1", { state: "OPTED_OUT" })],
      messages: [waiting("b1", "in1")],
    });
    expect(await pendingReply(store, "wamid.in1")).not.toBeNull();
  });

  it.each([
    ["unknown", {}, {}],
    ["already handled", { status: "HANDLED" as const }, {}],
    ["from a handed-off business", {}, { handoff: true }],
  ])("returns null for a message that is %s", async (label, msg, biz) => {
    const { store } = outreach({
      businesses: [business("b1", biz)],
      messages: [waiting("b1", "in1", 1, msg)],
    });
    const id = label === "unknown" ? "wamid.other" : "wamid.in1";
    expect(await pendingReply(store, id)).toBeNull();
  });
});

describe("enqueuePending", () => {
  const data = {
    businesses: [
      business("b1", { state: "REPLIED" }),
      business("b2", { state: "REPLIED", handoff: true }),
      business("b3", { state: "REPLIED", phone: "+5491100000003" }),
      business("b4", { state: "REPLIED" }),
      business("b5", { state: "PAID" }),
      business("b6", { state: "PAID", handoff: true }),
      business("b7", { state: "PAID", phone: "+5491100000003" }),
    ],
    optOuts: [{ phone: "+5491100000003", createdAt: hoursAgo(1) }],
    messages: [
      waiting("b1", "old", 3),
      waiting("b1", "new", 2),
      waiting("b2", "handed"),
      waiting("b3", "out"),
      waiting("b4", "stale", 25),
      message("b1", { id: "sent" }),
    ],
    orders: [
      order("o5", "b5", "PAID"),
      order("o6", "b6", "PAID"),
      // Nothing is delivered to a number that opted out.
      order("o7", "b7", "PAID"),
    ],
  };

  it("queues what was left unanswered or undelivered", async () => {
    const deps = { ...outreach(data), jobs: jobs() };
    await enqueuePending(deps);
    expect(deps.jobs.inboundMessage.mock.calls).toEqual([
      ["b1", "new"],
      ["b3", "out"],
    ]);
    expect(deps.jobs.deliverOrder.mock.calls).toEqual([["o5"]]);
  });

  it("queues nothing while paused", async () => {
    const deps = {
      ...outreach({ ...data, settings: { paused: true } }),
      jobs: jobs(),
    };
    await enqueuePending(deps);
    expect(deps.jobs.inboundMessage).not.toHaveBeenCalled();
    expect(deps.jobs.deliverOrder).not.toHaveBeenCalled();
  });

  it("goes on after one job cannot be queued", async () => {
    const deps = { ...outreach(data), jobs: jobs() };
    deps.jobs.inboundMessage.mockRejectedValue(new Error("down"));
    await enqueuePending(deps);
    expect(deps.jobs.deliverOrder).toHaveBeenCalled();
  });
});

import { describe, expect, it } from "vitest";
import {
  business,
  hoursAgo,
  inbound,
  message,
  NOW,
} from "@/src/application/testFixtures";
import {
  countSentToday,
  followUpDue,
  followUpShare,
  resumeState,
  windowOpen,
} from "@/src/domain/recontact";
import type { Message } from "@/src/domain/types";

const days = (n: number) => hoursAgo(n * 24);
const context = { now: NOW, testRecipient: null };

const first = (overrides: Partial<Message> = {}) =>
  message("b1", { createdAt: days(5), ...overrides });

const contacted = business("b1", { state: "CONTACTED", contactedAt: days(5) });

describe("followUpDue", () => {
  it("is due a few days after a first message nobody answered", () => {
    expect(followUpDue(contacted, [first()], context)).toBe(true);
  });

  // The daily run does not start at the same second every day.
  it("counts calendar days in Argentina, not hours", () => {
    // NOW is 27 December at 12:00 there.
    const at = (iso: string) => [first({ createdAt: new Date(iso) })];
    // 23 December 23:59.
    expect(
      followUpDue(contacted, at("2026-12-24T02:59:00Z"), context),
    ).toBe(true);
    // 24 December 00:00.
    expect(
      followUpDue(contacted, at("2026-12-24T03:00:00Z"), context),
    ).toBe(false);
  });

  // "A few days ago" would no longer be true.
  it("is not due once two weeks have passed", () => {
    expect(followUpDue(contacted, [first({ createdAt: days(14) })], context))
      .toBe(true);
    expect(followUpDue(contacted, [first({ createdAt: days(15) })], context))
      .toBe(false);
  });

  it.each([
    ["the first message may not have left", [first({ status: "SENDING" })]],
    ["the first message failed", [first({ status: "FAILED" })]],
    ["nothing was sent", []],
    ["the client wrote", [first(), inbound("b1", days(4))]],
    [
      "a follow-up was sent",
      [first(), first({ purpose: "FOLLOW_UP", createdAt: days(1) })],
    ],
    [
      "a follow-up may have left",
      [first(), first({ purpose: "FOLLOW_UP", status: "SENDING" })],
    ],
    [
      "Meta accepted a follow-up that did not arrive",
      [
        first(),
        first({
          purpose: "FOLLOW_UP",
          status: "FAILED",
          externalId: "wamid.2",
        }),
      ],
    ],
    ["the first message went to the test number", [first({ test: true })]],
  ])("is not due when %s", (_, messages) => {
    expect(followUpDue(contacted, messages, context)).toBe(false);
  });

  it("can be tried again when the follow-up was refused outright", () => {
    const refused = first({ purpose: "FOLLOW_UP", status: "FAILED" });
    expect(followUpDue(contacted, [first(), refused], context)).toBe(true);
  });

  // In a test run everything goes to the owner's number anyway.
  it("follows up a test send while there is still a test recipient", () => {
    expect(
      followUpDue(contacted, [first({ test: true })], {
        now: NOW,
        testRecipient: "+5491100000000",
      }),
    ).toBe(true);
  });

  it.each([
    ["handed to the owner", { handoff: true }],
    ["without a phone", { phone: null }],
    ["marked lost", { state: "LOST" as const }],
    ["opted out", { state: "OPTED_OUT" as const }],
    ["not on WhatsApp", { state: "UNREACHABLE" as const }],
    ["already talking", { state: "REPLIED" as const }],
  ])("is never due for a business %s", (_, overrides) => {
    expect(
      followUpDue({ ...contacted, ...overrides }, [first()], context),
    ).toBe(false);
  });
});

describe("followUpShare", () => {
  it.each([
    [1, 1],
    [2, 1],
    [3, 1],
    [10, 5],
    [50, 25],
  ])("of a daily cap of %i is %i", (cap, share) => {
    expect(followUpShare(cap)).toBe(share);
  });
});

describe("countSentToday", () => {
  it("counts templates that left, or may have left, today", () => {
    expect(
      countSentToday(
        [
          message("a"),
          message("b", { status: "SENDING", purpose: "FOLLOW_UP" }),
          message("c", { purpose: "RESUME" }),
          message("d", { status: "FAILED" }),
          message("e", { kind: "TEXT" }),
          // 2026-12-26 23:00 in Argentina.
          message("f", { createdAt: new Date("2026-12-27T02:00:00Z") }),
        ],
        NOW,
      ),
    ).toBe(3);
  });
});

describe("windowOpen", () => {
  it("lasts 24 hours from the client's last message", () => {
    expect(windowOpen([inbound("b1", hoursAgo(23))], NOW)).toBe(true);
    expect(windowOpen([inbound("b1", hoursAgo(24))], NOW)).toBe(false);
    expect(windowOpen([message("b1")], NOW)).toBe(false);
  });
});

describe("resumeState", () => {
  const replied = business("b1", { state: "REPLIED" });
  const quiet = [first(), inbound("b1", days(2))];
  const resume = (overrides: Partial<Message> = {}) =>
    first({ purpose: "RESUME", createdAt: days(1), ...overrides });

  it("is ready when a client who had replied went quiet", () => {
    expect(resumeState(replied, quiet, context)).toBe("READY");
    expect(
      resumeState({ ...replied, state: "PREVIEW_SENT" }, quiet, context),
    ).toBe("READY");
    expect(resumeState({ ...replied, handoff: true }, quiet, context)).toBe(
      "READY",
    );
  });

  it.each([
    ["was sent", resume()],
    ["may have left", resume({ status: "SENDING" })],
    ["was accepted", resume({ status: "FAILED", externalId: "wamid.r" })],
  ])("is used once a resume %s in this quiet period", (_, sent) => {
    expect(resumeState(replied, [...quiet, sent], context)).toBe("USED");
  });

  it("is ready again after a refused one, or once the client writes", () => {
    expect(
      resumeState(replied, [...quiet, resume({ status: "FAILED" })], context),
    ).toBe("READY");
    expect(
      resumeState(
        replied,
        [first(), resume({ createdAt: days(3) }), inbound("b1", days(2))],
        context,
      ),
    ).toBe("READY");
  });

  it.each([
    ["the window is open", [first(), inbound("b1", hoursAgo(2))]],
    ["the client never wrote", [first()]],
    ["we never contacted them", [inbound("b1", days(2))]],
    [
      "they asked to delete their data",
      [first(), { ...inbound("b1", days(2)), body: "Borren mis datos" }],
    ],
    [
      "the first message went to the test number",
      [first({ test: true }), inbound("b1", days(2))],
    ],
  ])("does not apply when %s", (_, messages) => {
    expect(resumeState(replied, messages, context)).toBeNull();
  });

  it.each([
    "NEW",
    "CONTACTED",
    "UNREACHABLE",
    "PAID",
    "DELIVERED",
    "LOST",
    "OPTED_OUT",
  ] as const)("does not apply to a business in %s", (state) => {
    expect(resumeState({ ...replied, state }, quiet, context)).toBeNull();
  });

  it("does not apply without a phone", () => {
    expect(resumeState({ ...replied, phone: null }, quiet, context)).toBeNull();
  });
});

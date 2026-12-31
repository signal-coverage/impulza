import { describe, expect, it } from "vitest";
import {
  axisMax,
  describeRun,
  formatArs,
  formatShortDate,
  reversalLabel,
  weekdayLabel,
} from "@/src/ui/format";

describe("reversalLabel", () => {
  it("names each way money goes back, in words", () => {
    expect(
      (["PARTIAL_REFUND", "REFUNDED", "CHARGED_BACK"] as const).map(
        reversalLabel,
      ),
    ).toEqual(["Partly refunded", "Refunded", "Charged back"]);
  });
});

describe("formatArs", () => {
  it("uses the Argentine thousands separator", () => {
    expect(formatArs(1_234_567)).toBe("$ 1.234.567");
    expect(formatArs(0)).toBe("$ 0");
  });
});

describe("dates", () => {
  it("shows the Argentina day of an instant", () => {
    expect(formatShortDate("2026-04-19T01:00:00.000Z")).toBe("18 Apr");
  });

  it("labels a date key with its weekday", () => {
    expect(weekdayLabel("2026-12-28")).toBe("Mon");
  });
});

describe("axisMax", () => {
  it.each([
    [0, 2],
    [2, 2],
    [3, 4],
    [7, 10],
    [11, 20],
    [43, 50],
    [51, 60],
  ])("rounds %i up to %i", (value, max) => {
    expect(axisMax(value)).toBe(max);
  });
});

describe("describeRun", () => {
  it("says when nothing could be sent for lack of keys", () => {
    expect(
      describeRun({
        contacted: 0,
        unreachable: 0,
        reason: "NOT_CONFIGURED",
      }),
    ).toContain("Sending messages is not set up in this deployment.");
  });

  it("counts the follow-ups when there were any", () => {
    expect(
      describeRun({ contacted: 3, unreachable: 0, followedUp: 2 }),
    ).toBe("Contacted 3, unreachable 0. Followed up 2.");
  });

  it("says when the follow-up was refused", () => {
    expect(
      describeRun({
        contacted: 1,
        unreachable: 0,
        followUpsFailed: true,
        reason: "QUEUE_EXHAUSTED",
      }),
    ).toBe(
      "Contacted 1, unreachable 0. WhatsApp kept refusing the follow-up. No more candidates in the active targets.",
    );
  });

  it("summarizes a run and why it stopped", () => {
    expect(
      describeRun({ contacted: 10, unreachable: 2, reason: "CAP_REACHED" }),
    ).toBe("Contacted 10, unreachable 2. The daily cap is reached.");
  });

  it.each([
    ["PAUSED", "Outreach is paused."],
    ["QUEUE_EXHAUSTED", "No more candidates in the active targets."],
    ["SEND_FAILED", "WhatsApp kept refusing messages."],
  ] as const)("explains %s", (reason, text) => {
    expect(describeRun({ contacted: 0, unreachable: 0, reason })).toContain(
      text,
    );
  });
});

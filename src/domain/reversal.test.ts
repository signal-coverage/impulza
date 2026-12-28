import { describe, expect, it } from "vitest";
import {
  isFullyReversed,
  isNews,
  keptArs,
  owesDelivery,
} from "@/src/domain/reversal";
import type { ReversalKind } from "@/src/domain/types";

const reversal = (kind: ReversalKind, amountArs: number) => ({
  kind,
  amountArs,
  at: new Date("2026-12-29T12:00:00Z"),
});

describe("reversals", () => {
  it("takes only reports that say more than what is on record", () => {
    const partial = reversal("PARTIAL_REFUND", 300);
    expect(isNews(undefined, partial)).toBe(true);
    expect(isNews(partial, partial)).toBe(false);
    expect(isNews(partial, reversal("PARTIAL_REFUND", 400))).toBe(true);
    expect(isNews(partial, reversal("REFUNDED", 1000))).toBe(true);
    expect(isNews(reversal("REFUNDED", 1000), partial)).toBe(false);
    expect(
      isNews(reversal("CHARGED_BACK", 1000), reversal("REFUNDED", 1000)),
    ).toBe(false);
  });

  it("keeps what was paid and not given back", () => {
    const order = { status: "DELIVERED" as const, amountArs: 1000 };
    expect(keptArs(order)).toBe(1000);
    expect(
      keptArs({ ...order, reversal: reversal("PARTIAL_REFUND", 300) }),
    ).toBe(700);
    expect(
      keptArs({ ...order, reversal: reversal("CHARGED_BACK", 1000) }),
    ).toBe(0);
    expect(keptArs({ ...order, status: "PENDING" })).toBe(0);
  });

  it("owes no site once all the money went back", () => {
    const order = { status: "PAID" as const };
    expect(owesDelivery(order)).toBe(true);
    expect(
      owesDelivery({ ...order, reversal: reversal("PARTIAL_REFUND", 1) }),
    ).toBe(true);
    expect(owesDelivery({ ...order, reversal: reversal("REFUNDED", 1) })).toBe(
      false,
    );
    expect(owesDelivery({ status: "DELIVERED" })).toBe(false);
    expect(isFullyReversed({})).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { business, inbound, message } from "@/src/application/testFixtures";
import { buildFunnel } from "@/src/domain/funnel";
import type {
  Business,
  BusinessState,
  Message,
  Order,
} from "@/src/domain/types";

const at = new Date("2026-12-27T12:00:00Z");

const contacted = (
  id: string,
  state: BusinessState = "CONTACTED",
  overrides: Partial<Business> = {},
) => business(id, { state, contactedAt: at, ...overrides });

const previewMessage = (id: string, overrides: Partial<Message> = {}) =>
  message(id, {
    kind: "TEXT",
    author: "AGENT",
    body: "Mirá tu muestra: https://impulza.example/p/abc-DEF_123",
    ...overrides,
  });

const order = (businessId: string, overrides: Partial<Order> = {}) =>
  ({
    id: `order-${businessId}`,
    businessId,
    amountArs: 1000,
    status: "PAID",
    ...overrides,
  }) as Order;

const counts = (
  businesses: Business[],
  messages: Message[] = [],
  orders: Order[] = [],
) => buildFunnel(businesses, messages, orders).steps.map((step) => step.count);

describe("the sales funnel", () => {
  it("counts every step a business went through, with the conversion", () => {
    const funnel = buildFunnel(
      [
        contacted("a"),
        contacted("b", "REPLIED"),
        contacted("c", "PREVIEW_SENT"),
        contacted("d", "DELIVERED"),
        business("e"),
      ],
      [],
      [order("d", { status: "DELIVERED" })],
    );
    expect(funnel.steps).toEqual([
      { id: "contacted", count: 4, fromPrevious: null },
      { id: "replied", count: 3, fromPrevious: 3 / 4 },
      { id: "previewSent", count: 2, fromPrevious: 2 / 3 },
      { id: "sold", count: 1, fromPrevious: 1 / 2 },
    ]);
    expect(funnel.reversed).toBe(0);
  });

  it("has no conversion out of an empty step", () => {
    expect(buildFunnel([], [], []).steps).toEqual([
      { id: "contacted", count: 0, fromPrevious: null },
      { id: "replied", count: 0, fromPrevious: null },
      { id: "previewSent", count: 0, fromPrevious: null },
      { id: "sold", count: 0, fromPrevious: null },
    ]);
  });

  it("keeps a business in the steps it passed after it is lost or opts out", () => {
    const messages = [
      inbound("lost", at),
      previewMessage("lost"),
      inbound("out", at),
    ];
    expect(
      counts(
        [contacted("lost", "LOST"), contacted("out", "OPTED_OUT")],
        messages,
      ),
    ).toEqual([2, 2, 1, 0]);
  });

  it("does not count a preview that never left", () => {
    expect(
      counts(
        [contacted("a", "REPLIED")],
        [inbound("a", at), previewMessage("a", { status: "FAILED" })],
      ),
    ).toEqual([1, 1, 0, 0]);
  });

  it("does not count who wrote without having been contacted", () => {
    expect(
      counts(
        [business("a"), business("b", { state: "OPTED_OUT" })],
        [inbound("a", at), inbound("b", at)],
      ),
    ).toEqual([0, 0, 0, 0]);
  });

  it("leaves out a business only ever written to in a test run", () => {
    const test = { test: true as const };
    expect(
      counts(
        [contacted("t", "DELIVERED")],
        [
          message("t", test),
          { ...inbound("t", at), ...test },
          previewMessage("t", test),
        ],
        [order("t")],
      ),
    ).toEqual([0, 0, 0, 0]);
  });

  it("ignores the test traffic of a business that was really contacted", () => {
    const test = { test: true as const };
    // The owner turned test mode on and played the client of the last chat.
    expect(
      counts(
        [contacted("a", "PREVIEW_SENT")],
        [
          message("a"),
          { ...inbound("a", at), ...test },
          previewMessage("a", test),
        ],
      ),
    ).toEqual([1, 0, 0, 0]);
  });

  it("takes a sale given back in full out of sold, not out of the earlier steps", () => {
    const reversal = (
      kind: "REFUNDED" | "CHARGED_BACK" | "PARTIAL_REFUND",
    ) => ({
      reversal: { kind, amountArs: 1000, at },
    });
    const businesses = ["a", "b", "c"].map((id) => contacted(id, "DELIVERED"));
    const orders = [
      order("a", reversal("REFUNDED")),
      order("b", reversal("CHARGED_BACK")),
      order("c", reversal("PARTIAL_REFUND")),
    ];
    const funnel = buildFunnel(businesses, [], orders);
    expect(funnel.steps.map((step) => step.count)).toEqual([3, 3, 3, 1]);
    expect(funnel.reversed).toBe(2);
  });

  it("does not count an unpaid order as sold", () => {
    expect(
      counts(
        [contacted("a", "PREVIEW_SENT")],
        [],
        [order("a", { status: "PENDING" })],
      ),
    ).toEqual([1, 1, 1, 0]);
  });
});

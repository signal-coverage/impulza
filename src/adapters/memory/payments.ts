import type { Checkout, Payments } from "@/src/ports/payments";

export interface FakePayments extends Payments {
  /** Simulates a client paying the order; returns the paid checkout's id. */
  approve(
    order: { id: string; amountArs: number },
    overrides?: Partial<Checkout>,
  ): string;
  /** Changes a checkout afterwards, as a refund does. */
  change(checkoutId: string, changes: Partial<Checkout>): void;
}

/** Development and tests only: no money ever moves. */
export function createFakePayments(): FakePayments {
  const checkouts = new Map<string, Checkout>();
  const open = (amount: number, orderId: string): Checkout => ({
    status: "OPEN",
    amount,
    paidAmount: 0,
    currency: "ARS",
    orderId,
  });
  return {
    async createCheckout({ id, amountArs, replaces }) {
      const checkoutId = replaces
        ? `fake-checkout-${id}-${crypto.randomUUID()}`
        : `fake-checkout-${id}`;
      checkouts.set(checkoutId, open(amountArs, id));
      return { checkoutId, url: `https://example.com/demo-checkout/${id}` };
    },
    async getCheckout(checkoutId) {
      return checkouts.get(checkoutId) ?? null;
    },
    change(checkoutId, changes) {
      const found = checkouts.get(checkoutId);
      if (found) checkouts.set(checkoutId, { ...found, ...changes });
    },
    approve(order, overrides = {}) {
      const id = `fake-pay-${crypto.randomUUID()}`;
      checkouts.set(id, {
        ...open(order.amountArs, order.id),
        status: "PAID",
        paidAmount: overrides.amount ?? order.amountArs,
        ...overrides,
      });
      return id;
    },
  };
}

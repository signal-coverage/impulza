import type { Payment, Payments } from "@/src/ports/payments";

export interface FakePayments extends Payments {
  /** Simulates a client paying the order; returns the payment id. */
  approve(
    order: { id: string; amountArs: number },
    overrides?: Partial<Payment>,
  ): string;
}

/** Development and tests only: no money ever moves. */
export function createFakePayments(): FakePayments {
  const payments = new Map<string, Payment>();
  return {
    async createPreference({ id }) {
      return {
        preferenceId: `fake-pref-${id}`,
        url: `https://example.com/demo-checkout/${id}`,
      };
    },
    async getPayment(id) {
      return payments.get(id) ?? null;
    },
    approve(order, overrides = {}) {
      const id = `fake-pay-${crypto.randomUUID()}`;
      payments.set(id, {
        status: "approved",
        amount: order.amountArs,
        currency: "ARS",
        orderId: order.id,
        ...overrides,
      });
      return id;
    },
  };
}

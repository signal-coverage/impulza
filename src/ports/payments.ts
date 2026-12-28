import type { ReversalKind } from "@/src/domain/types";

export interface CheckoutLink {
  checkoutId: string;
  url: string;
}

/** CLOSED: it can no longer be paid. OPEN: neither paid nor closed. */
export type CheckoutStatus = "OPEN" | "PAID" | "CLOSED";

export interface Checkout {
  status: CheckoutStatus;
  /** What the checkout charges. */
  amount: number;
  /** What the client has paid. */
  paidAmount: number;
  currency: string;
  /** The order the checkout was created for. */
  orderId: string | null;
  /** Money given or taken back after it was paid. */
  reversal?: { kind: ReversalKind; amountArs: number };
}

export interface Payments {
  /**
   * Safe to retry: asking again for the same order makes no second checkout.
   * `replaces` asks for a new one in place of a closed one.
   */
  createCheckout(order: {
    id: string;
    amountArs: number;
    title: string;
    replaces?: string | null;
    /** The one the client gave, if any: the adapter decides what to send. */
    payerEmail?: string;
  }): Promise<CheckoutLink>;
  /** Null when the checkout does not exist. */
  getCheckout(checkoutId: string): Promise<Checkout | null>;
}

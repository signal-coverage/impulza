/** Money going back to the client after a payment: refunds and chargebacks. */
import type { Order, Reversal, ReversalKind } from "@/src/domain/types";

/** Later in the list is worse news and replaces what came before. */
export const REVERSAL_KINDS: readonly ReversalKind[] = [
  "PARTIAL_REFUND",
  "REFUNDED",
  "CHARGED_BACK",
];

const rank = (kind: ReversalKind) => REVERSAL_KINDS.indexOf(kind);

/**
 * Whether a report says more than what is on record, so that a repeat or a
 * notification that arrives late changes nothing.
 */
export function isNews(current: Reversal | undefined, next: Reversal): boolean {
  if (!current) return true;
  if (current.kind !== next.kind) return rank(next.kind) > rank(current.kind);
  return next.amountArs > current.amountArs;
}

/** All of the money went back, or is being taken back. */
export function isFullyReversed({
  reversal,
}: Pick<Order, "reversal">): boolean {
  return reversal !== undefined && reversal.kind !== "PARTIAL_REFUND";
}

/** What we still hold of an order's money. */
export function keptArs({
  status,
  amountArs,
  reversal,
}: Pick<Order, "status" | "amountArs" | "reversal">): number {
  if (status === "PENDING") return 0;
  return Math.max(0, amountArs - (reversal?.amountArs ?? 0));
}

/** Paid and not given back, and the client has no site yet. */
export function owesDelivery(
  order: Pick<Order, "status" | "reversal">,
): boolean {
  return order.status === "PAID" && !isFullyReversed(order);
}

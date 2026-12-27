import { advanceBusiness } from "@/src/application/advanceBusiness";
import type { Jobs } from "@/src/ports/jobs";
import type { Payments } from "@/src/ports/payments";
import type { Store } from "@/src/ports/store";

const CURRENCY = "ARS";

/**
 * Applies a payment reported by a webhook. Everything is read from the payments
 * API, and calling it again with the same payment is safe.
 */
export async function confirmPayment(
  deps: { store: Store; payments: Payments; jobs: Jobs },
  paymentId: string,
): Promise<void> {
  const { store, payments, jobs } = deps;
  const payment = await payments.getPayment(paymentId);
  if (payment?.status !== "approved" || !payment.orderId) return;
  const order = await store.getOrder(payment.orderId);
  if (!order) return;

  const handOff = () =>
    store.updateBusiness(order.businessId, { handoff: true });

  if (order.status === "PENDING") {
    if (
      payment.amount !== order.amountArs ||
      payment.currency !== CURRENCY
    ) {
      console.warn("Payment does not match its order", order.id, paymentId);
      await handOff();
      return;
    }
    await store.markOrderPaid(order.id, paymentId);
  }

  const paid = await store.getOrder(order.id);
  if (!paid || paid.status === "PENDING") return;
  // The owner has to refund a second payment of the same order.
  if (paid.paymentId !== paymentId) {
    console.warn("Order paid twice", order.id, paymentId);
    await handOff();
    return;
  }
  if (paid.status === "DELIVERED") return;

  await advanceBusiness(
    store,
    paid.businessId,
    "REPLIED",
    "PREVIEW_SENT",
    "PAID",
  );
  const business = await store.getBusiness(paid.businessId);
  if (business?.state === "OPTED_OUT") await handOff();
  // Queued again on a redelivery, in case queueing failed before.
  await jobs.deliverOrder(paid.id);
}

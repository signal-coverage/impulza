import { advanceBusiness } from "@/src/application/advanceBusiness";
import type {
  OwnerAlerts,
  PaymentProblem,
} from "@/src/application/ownerAlerts";
import { isFullyReversed, isNews } from "@/src/domain/reversal";
import type { Order } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { Jobs } from "@/src/ports/jobs";
import type { Payments } from "@/src/ports/payments";
import type { Store } from "@/src/ports/store";

const CURRENCY = "ARS";

/**
 * Applies a payment, a refund or a chargeback reported by a webhook.
 * `paymentId` is the id of the paid checkout. Everything is read from the
 * payments API, and calling it again with the same id is safe.
 */
export async function confirmPayment(
  deps: {
    store: Store;
    payments: Payments;
    jobs: Jobs;
    clock: Clock;
    alerts?: OwnerAlerts;
  },
  paymentId: string,
): Promise<void> {
  const { store, payments, jobs, clock, alerts } = deps;
  const checkout = await payments.getCheckout(paymentId);
  if (!checkout?.orderId) return;
  const { reversal } = checkout;
  if (checkout.status !== "PAID" && !reversal) return;
  const order = await store.getOrder(checkout.orderId);
  if (!order) return;

  const handOff = async () => {
    // A deleted business has no chat left to hand over.
    const business = await store.getBusiness(order.businessId);
    if (business) await store.updateBusiness(business.id, { handoff: true });
    return business;
  };
  // Handed off too, but the email says what happened to the money.
  const problem = async (reason: PaymentProblem) => {
    const business = await handOff();
    await alerts?.send({
      kind: "PAYMENT_PROBLEM",
      reason,
      paymentId,
      ...(business && { businessId: business.id }),
    });
  };

  const recordReversal = async (
    current: Order,
    found: NonNullable<typeof reversal>,
  ) => {
    const next = { ...found, at: clock.now() };
    if (!isNews(current.reversal, next)) return;
    // Recorded after the handoff, so a redelivery finds it still to be done.
    const business = await handOff();
    if (!(await store.recordReversal(current.id, next))) return;
    await alerts?.send({
      kind: "PAYMENT_REVERSED",
      reversal: next.kind,
      amountArs: next.amountArs,
      orderId: current.id,
      paymentId,
      ...(business && { businessId: business.id }),
    });
  };

  // True only for the call that marks it paid, so that is reported once.
  let newlyPaid = false;
  if (order.status === "PENDING") {
    if (
      checkout.amount !== order.amountArs ||
      // Financing costs may add to what was paid, never take from it. Once
      // money went back, what is left says nothing about what was paid.
      (!reversal && !(checkout.paidAmount >= order.amountArs)) ||
      checkout.currency !== CURRENCY
    ) {
      console.warn("Payment does not match its order", order.id, paymentId);
      await problem("MISMATCH");
      return;
    }
    newlyPaid = (await store.markOrderPaid(order.id, paymentId)) !== null;
  }

  const paid = await store.getOrder(order.id);
  if (!paid || paid.status === "PENDING") return;
  // The owner has to refund a second payment of the same order.
  if (paid.paymentId !== paymentId) {
    console.warn("Order paid twice", order.id, paymentId);
    await problem(reversal ? "EXTRA_REVERSED" : "PAID_TWICE");
    return;
  }
  if (reversal) await recordReversal(paid, reversal);
  if (paid.status === "DELIVERED") return;
  // A reversal on record stands, even if this report says paid.
  const latest = await store.getOrder(paid.id);
  const reversed = latest !== null && isFullyReversed(latest);

  const payer = await store.getBusiness(paid.businessId);
  if (!payer) {
    // Paid with a link sent before the business was deleted.
    console.warn("Payment for a deleted business", order.id, paymentId);
    if (newlyPaid && !reversed) await problem("DELETED");
    return;
  }
  const optedOut = payer.state === "OPTED_OUT";
  if (newlyPaid && !reversed) {
    if (optedOut) await problem("OPTED_OUT");
    else {
      await alerts?.send({
        kind: "PAYMENT_RECEIVED",
        businessId: payer.id,
        orderId: paid.id,
        amountArs: paid.amountArs,
      });
    }
  }

  await advanceBusiness(
    store,
    paid.businessId,
    "REPLIED",
    "PREVIEW_SENT",
    "PAID",
  );
  // The money went back: nothing is sent.
  if (reversed) return;
  if (optedOut) await handOff();
  // Queued again on a redelivery, in case queueing failed before.
  await jobs.deliverOrder(paid.id);
}

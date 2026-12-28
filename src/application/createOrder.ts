import { priceFor } from "@/src/domain/price";
import { randomToken } from "@/src/domain/token";
import type { Order } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { Payments } from "@/src/ports/payments";
import type { Store } from "@/src/ports/store";

export const ORDER_TITLE = "Sitio web - Impulza";

export class NoPriceError extends Error {
  constructor() {
    super("No price is defined for this offer");
    this.name = "NoPriceError";
  }
}

/**
 * The order the client pays. The amount always comes from Settings, and a
 * pending order keeps the amount of the link already sent. That link is
 * replaced once it can no longer be paid: a rejected or expired one is dead.
 */
export async function createOrder(
  deps: { store: Store; clock: Clock; payments: Payments },
  businessId: string,
): Promise<Order> {
  const { store, clock, payments } = deps;
  const business = await store.getBusiness(businessId);
  if (!business) throw new Error(`Business ${businessId} not found`);

  const pending = (
    await store.listOrders({ businessId, status: "PENDING" })
  ).at(-1);
  if (pending?.paymentUrl && pending.preferenceId) {
    const checkout = await payments.getCheckout(pending.preferenceId);
    if (checkout && checkout.status !== "CLOSED") return pending;
  }

  let order = pending;
  if (!order) {
    const amountArs = priceFor(business.offer, await store.getSettings());
    if (amountArs === null) throw new NoPriceError();
    order = await store.insertOrder({
      businessId,
      amountArs,
      status: "PENDING",
      preferenceId: null,
      paymentId: null,
      paymentUrl: null,
      downloadToken: randomToken(),
      createdAt: clock.now(),
    });
  }

  const link = await payments.createCheckout({
    id: order.id,
    amountArs: order.amountArs,
    title: ORDER_TITLE,
    replaces: order.preferenceId,
    payerEmail: business.payerEmail,
  });
  return store.updateOrder(order.id, {
    preferenceId: link.checkoutId,
    paymentUrl: link.url,
  });
}

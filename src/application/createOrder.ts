import { priceFor } from "@/src/domain/price";
import { randomToken } from "@/src/domain/token";
import type { Order } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { Payments } from "@/src/ports/payments";
import type { Store } from "@/src/ports/store";

export const ORDER_TITLE = "Sitio web - Que te vean";

export class NoPriceError extends Error {
  constructor() {
    super("No price is defined for this offer");
    this.name = "NoPriceError";
  }
}

/**
 * The order the client pays. The amount always comes from Settings, and a
 * pending order keeps the amount of the link already sent.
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
  if (pending?.paymentUrl) return pending;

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

  const preference = await payments.createPreference({
    id: order.id,
    amountArs: order.amountArs,
    title: ORDER_TITLE,
  });
  return store.updateOrder(order.id, {
    preferenceId: preference.preferenceId,
    paymentUrl: preference.url,
  });
}

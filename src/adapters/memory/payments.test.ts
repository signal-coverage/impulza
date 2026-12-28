import { describe, expect, it } from "vitest";
import { createFakePayments } from "@/src/adapters/memory/payments";

const order = { id: "o1", amountArs: 1000, title: "Sitio web" };

describe("fake payments", () => {
  it("creates an obviously fake checkout link that is still unpaid", async () => {
    const payments = createFakePayments();
    const link = await payments.createCheckout(order);
    expect(link.url).toBe("https://example.com/demo-checkout/o1");
    expect(await payments.getCheckout(link.checkoutId)).toEqual({
      status: "OPEN",
      amount: 1000,
      paidAmount: 0,
      currency: "ARS",
      orderId: "o1",
    });
  });

  it("gives a replacement another id", async () => {
    const payments = createFakePayments();
    const first = await payments.createCheckout(order);
    const second = await payments.createCheckout({
      ...order,
      replaces: first.checkoutId,
    });
    expect(second.checkoutId).not.toBe(first.checkoutId);
  });

  it("serves a paid checkout only after approving it", async () => {
    const payments = createFakePayments();
    expect(await payments.getCheckout("missing")).toBeNull();
    const id = payments.approve(order);
    expect(await payments.getCheckout(id)).toEqual({
      status: "PAID",
      amount: 1000,
      paidAmount: 1000,
      currency: "ARS",
      orderId: "o1",
    });
  });

  it("can approve with a different amount or currency", async () => {
    const payments = createFakePayments();
    const id = payments.approve(order, { amount: 1, currency: "USD" });
    expect(await payments.getCheckout(id)).toMatchObject({
      amount: 1,
      currency: "USD",
    });
  });
});

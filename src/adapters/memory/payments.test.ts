import { describe, expect, it } from "vitest";
import { createFakePayments } from "@/src/adapters/memory/payments";

const order = { id: "o1", amountArs: 1000, title: "Sitio web" };

describe("fake payments", () => {
  it("creates an obviously fake checkout link", async () => {
    const preference = await createFakePayments().createPreference(order);
    expect(preference.url).toBe("https://example.com/demo-checkout/o1");
  });

  it("serves an approved payment only after approving it", async () => {
    const payments = createFakePayments();
    expect(await payments.getPayment("missing")).toBeNull();
    const id = payments.approve(order);
    expect(await payments.getPayment(id)).toEqual({
      status: "approved",
      amount: 1000,
      currency: "ARS",
      orderId: "o1",
    });
  });

  it("can approve with a different amount or currency", async () => {
    const payments = createFakePayments();
    const id = payments.approve(order, { amount: 1, currency: "USD" });
    expect(await payments.getPayment(id)).toMatchObject({
      amount: 1,
      currency: "USD",
    });
  });
});

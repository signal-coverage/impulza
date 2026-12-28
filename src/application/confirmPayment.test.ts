import { describe, expect, it, vi } from "vitest";
import { createFakePayments } from "@/src/adapters/memory/payments";
import { confirmPayment } from "@/src/application/confirmPayment";
import { business, hoursAgo, outreach } from "@/src/application/testFixtures";
import type { BusinessState, Order } from "@/src/domain/types";

const order: Order = {
  id: "o1",
  businessId: "b1",
  amountArs: 1000,
  status: "PENDING",
  preferenceId: "pref",
  paymentId: null,
  paymentUrl: "https://pay",
  downloadToken: "d1",
  createdAt: hoursAgo(2),
};

function setup(state: BusinessState = "PREVIEW_SENT") {
  const payments = createFakePayments();
  const jobs = {
    inboundMessage: vi.fn(async () => {}),
    deliverOrder: vi.fn(async () => {}),
  };
  const deps = {
    ...outreach({
      businesses: [business("b1", { state })],
      orders: [order],
    }),
    payments,
    jobs,
  };
  const read = async () => ({
    order: (await deps.store.getOrder("o1"))!,
    business: (await deps.store.getBusiness("b1"))!,
  });
  return { deps, payments, jobs, read };
}

describe("confirmPayment", () => {
  it("marks the order paid and queues the delivery", async () => {
    const { deps, payments, jobs, read } = setup();
    const paymentId = payments.approve(order);
    await confirmPayment(deps, paymentId);
    const after = await read();
    expect(after.order).toMatchObject({ status: "PAID", paymentId });
    expect(after.business).toMatchObject({ state: "PAID", handoff: false });
    expect(jobs.deliverOrder).toHaveBeenCalledWith("o1");
  });

  it.each([
    ["a different amount", { amount: 999 }],
    ["less money paid than charged", { paidAmount: 999 }],
    ["a different currency", { currency: "USD" }],
  ])("keeps the order pending and hands off on %s", async (_, overrides) => {
    const { deps, payments, jobs, read } = setup();
    await confirmPayment(deps, payments.approve(order, overrides));
    const after = await read();
    expect(after.order).toMatchObject({ status: "PENDING", paymentId: null });
    expect(after.business).toMatchObject({
      state: "PREVIEW_SENT",
      handoff: true,
    });
    expect(jobs.deliverOrder).not.toHaveBeenCalled();
  });

  it.each([
    ["is still open", { status: "OPEN" as const }],
    ["was closed unpaid", { status: "CLOSED" as const }],
    ["has no order", { orderId: null }],
    ["names an unknown order", { orderId: "nope" }],
  ])("ignores a payment that %s", async (_, overrides) => {
    const { deps, payments, jobs, read } = setup();
    await confirmPayment(deps, payments.approve(order, overrides));
    expect((await read()).order.status).toBe("PENDING");
    expect((await read()).business.handoff).toBe(false);
    expect(jobs.deliverOrder).not.toHaveBeenCalled();
  });

  it("ignores a payment that does not exist", async () => {
    const { deps, read } = setup();
    await confirmPayment(deps, "nope");
    expect((await read()).order.status).toBe("PENDING");
  });

  it("accepts more money than charged, as financing costs add up", async () => {
    const { deps, payments, read } = setup();
    await confirmPayment(deps, payments.approve(order, { paidAmount: 1200 }));
    expect((await read()).order.status).toBe("PAID");
  });

  it("pays the order when an early notification is followed by the paid one", async () => {
    const { deps, payments, jobs, read } = setup();
    const link = await payments.createCheckout({ ...order, title: "Sitio" });
    await confirmPayment(deps, link.checkoutId);
    expect((await read()).order.status).toBe("PENDING");
    const paymentId = payments.approve(order);
    await confirmPayment(deps, paymentId);
    // A late notification about the unpaid checkout changes nothing.
    await confirmPayment(deps, link.checkoutId);
    expect((await read()).order).toMatchObject({ status: "PAID", paymentId });
    expect((await read()).business.handoff).toBe(false);
    expect(jobs.deliverOrder).toHaveBeenCalledTimes(1);
  });

  it("queues the delivery again when the first queueing failed", async () => {
    const { deps, payments, jobs, read } = setup();
    jobs.deliverOrder.mockRejectedValueOnce(new Error("queue down"));
    const paymentId = payments.approve(order);
    await expect(confirmPayment(deps, paymentId)).rejects.toThrow();
    await confirmPayment(deps, paymentId);
    expect((await read()).order.status).toBe("PAID");
    expect(jobs.deliverOrder).toHaveBeenCalledTimes(2);
  });

  it("queues nothing for a payment already delivered", async () => {
    const { deps, payments, jobs } = setup();
    const paymentId = payments.approve(order);
    await confirmPayment(deps, paymentId);
    await deps.store.updateOrder("o1", { status: "DELIVERED" });
    jobs.deliverOrder.mockClear();
    await confirmPayment(deps, paymentId);
    expect(jobs.deliverOrder).not.toHaveBeenCalled();
  });

  it("hands off when a paid order is paid a second time", async () => {
    const { deps, payments, jobs, read } = setup();
    await confirmPayment(deps, payments.approve(order));
    jobs.deliverOrder.mockClear();
    await confirmPayment(deps, payments.approve(order));
    expect((await read()).business.handoff).toBe(true);
    expect(jobs.deliverOrder).not.toHaveBeenCalled();
  });

  it.each(["REPLIED", "LOST"] as const)(
    "moves a %s business to PAID, since the money arrived",
    async (state) => {
      const { deps, payments, read } = setup(state);
      await confirmPayment(deps, payments.approve(order));
      expect((await read()).business.state).toBe("PAID");
    },
  );

  it("records the payment of an opted-out business and hands off", async () => {
    const { deps, payments, read } = setup("OPTED_OUT");
    await confirmPayment(deps, payments.approve(order));
    const after = await read();
    expect(after.order.status).toBe("PAID");
    expect(after.business).toMatchObject({
      state: "OPTED_OUT",
      handoff: true,
    });
  });
});

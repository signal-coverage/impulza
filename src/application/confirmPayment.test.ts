import { describe, expect, it, vi } from "vitest";
import { createFakePayments } from "@/src/adapters/memory/payments";
import { confirmPayment } from "@/src/application/confirmPayment";
import {
  business,
  hoursAgo,
  NOW,
  outreach,
} from "@/src/application/testFixtures";
import type { Checkout } from "@/src/ports/payments";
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

describe("refunds and chargebacks", () => {
  const refunded = { kind: "REFUNDED" as const, amountArs: 1000 };
  const partly = { kind: "PARTIAL_REFUND" as const, amountArs: 300 };

  async function paid() {
    const context = setup();
    const alerts = { send: vi.fn(async () => {}) };
    const deps = { ...context.deps, alerts };
    const paymentId = context.payments.approve(order);
    await confirmPayment(deps, paymentId);
    context.jobs.deliverOrder.mockClear();
    alerts.send.mockClear();
    const takeBack = async (
      reversal: NonNullable<Checkout["reversal"]>,
      status: Checkout["status"] = "CLOSED",
    ) => {
      context.payments.change(paymentId, { status, reversal });
      await confirmPayment(deps, paymentId);
    };
    return { ...context, deps, alerts, paymentId, takeBack };
  }

  it("records a refund, hands the chat over and tells the owner once", async () => {
    const { deps, alerts, read, takeBack, paymentId } = await paid();
    await deps.store.updateOrder("o1", { status: "DELIVERED" });
    await takeBack(refunded);
    await confirmPayment(deps, paymentId);
    const after = await read();
    expect(after.order).toMatchObject({
      status: "DELIVERED",
      reversal: { ...refunded, at: NOW },
    });
    expect(after.business.handoff).toBe(true);
    expect(alerts.send.mock.calls).toEqual([
      [
        {
          kind: "PAYMENT_REVERSED",
          reversal: "REFUNDED",
          amountArs: 1000,
          orderId: "o1",
          paymentId,
          businessId: "b1",
        },
      ],
    ]);
  });

  it("sends nothing to a client whose money went back", async () => {
    const { jobs, takeBack } = await paid();
    await takeBack(refunded);
    expect(jobs.deliverOrder).not.toHaveBeenCalled();
  });

  it("is not undone by a paid notification that arrives late", async () => {
    const { deps, payments, jobs, alerts, read, takeBack, paymentId } =
      await paid();
    await takeBack(refunded);
    alerts.send.mockClear();
    // Even if the API still answered with the earlier state.
    payments.change(paymentId, { status: "PAID", reversal: undefined });
    await confirmPayment(deps, paymentId);
    expect((await read()).order.reversal).toMatchObject(refunded);
    expect(jobs.deliverOrder).not.toHaveBeenCalled();
    expect(alerts.send).not.toHaveBeenCalled();
  });

  it("still delivers after a partial refund, and reports what follows it", async () => {
    const { jobs, alerts, read, takeBack } = await paid();
    await takeBack(partly, "PAID");
    expect((await read()).order.reversal).toMatchObject(partly);
    expect(jobs.deliverOrder).toHaveBeenCalledWith("o1");

    await takeBack({ kind: "CHARGED_BACK", amountArs: 1000 });
    expect((await read()).order.reversal?.kind).toBe("CHARGED_BACK");
    expect(alerts.send).toHaveBeenCalledTimes(2);
  });

  it("records both facts when the first it hears of a payment is its refund", async () => {
    const { deps, payments, jobs, read } = setup();
    const alerts = { send: vi.fn(async () => {}) };
    const paymentId = payments.approve(order, {
      status: "CLOSED",
      paidAmount: 0,
      reversal: refunded,
    });
    await confirmPayment({ ...deps, alerts }, paymentId);
    const after = await read();
    expect(after.order).toMatchObject({ status: "PAID", paymentId });
    expect(after.order.reversal).toMatchObject(refunded);
    expect(after.business).toMatchObject({ state: "PAID", handoff: true });
    expect(jobs.deliverOrder).not.toHaveBeenCalled();
    expect(alerts.send.mock.calls.flat()).toEqual([
      expect.objectContaining({ kind: "PAYMENT_REVERSED" }),
    ]);
  });

  it("leaves the order alone when a second payment is refunded", async () => {
    const { deps, payments, alerts, read } = await paid();
    const second = payments.approve(order, {
      status: "CLOSED",
      reversal: refunded,
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await confirmPayment(deps, second);
    expect((await read()).order.reversal).toBeUndefined();
    expect(alerts.send).toHaveBeenCalledWith({
      kind: "PAYMENT_PROBLEM",
      reason: "EXTRA_REVERSED",
      paymentId: second,
      businessId: "b1",
    });
    vi.restoreAllMocks();
  });

  it("records it for a deleted business too", async () => {
    const { deps, alerts, takeBack } = await paid();
    await deps.store.removeBusiness("b1");
    await takeBack(refunded);
    expect((await deps.store.getOrder("o1"))?.reversal).toMatchObject(refunded);
    expect(alerts.send).toHaveBeenCalledWith(
      expect.not.objectContaining({ businessId: expect.anything() }),
    );
  });

  // Recorded last, so a redelivery finds it still to be done.
  it("finishes on the next delivery when the handoff fails", async () => {
    const { deps, alerts, read, takeBack, paymentId } = await paid();
    vi.spyOn(deps.store, "updateBusiness").mockRejectedValueOnce(
      new Error("database down"),
    );
    await expect(takeBack(refunded)).rejects.toThrow("database down");
    await confirmPayment(deps, paymentId);
    expect((await read()).business.handoff).toBe(true);
    expect(alerts.send).toHaveBeenCalledTimes(1);
  });
});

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

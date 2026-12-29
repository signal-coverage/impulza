import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createFakePayments } from "@/src/adapters/memory/payments";
import { business, hoursAgo, outreach } from "@/src/application/testFixtures";
import type { Order } from "@/src/domain/types";
import { readEnv } from "@/src/server/env";
import { receivePaymentWebhook } from "@/src/server/mercadoPagoWebhook";

const env = readEnv({ MERCADOPAGO_WEBHOOK_SECRET: "mp-secret" });
const order = {
  id: "o1",
  businessId: "b1",
  amountArs: 1000,
  status: "PENDING",
  paymentId: null,
  downloadToken: "d1",
  createdAt: hoursAgo(1),
} as Order;

function setup() {
  const payments = createFakePayments();
  const deps = {
    ...outreach({
      businesses: [business("b1", { state: "PREVIEW_SENT" })],
      orders: [order],
    }),
    env,
    payments,
    jobs: {
      inboundMessage: vi.fn(async () => {}),
      deliverOrder: vi.fn(async () => {}),
    },
  };
  return { deps, payments };
}

function notify(
  dataId: string,
  options: { secret?: string; type?: string; signedId?: string } = {},
) {
  const { secret = "mp-secret", type = "order", signedId = dataId } = options;
  const manifest = `id:${signedId.toLowerCase()};request-id:req-1;ts:1700000000;`;
  const hash = createHmac("sha256", secret).update(manifest).digest("hex");
  return new Request(
    `https://crm.example.com/api/webhooks/mercadopago?data.id=${dataId}&type=${type}`,
    {
      method: "POST",
      // The body is not trusted: it claims another payment.
      body: JSON.stringify({ type, data: { id: "other" }, amount: 1 }),
      headers: {
        "x-signature": `ts=1700000000,v1=${hash}`,
        "x-request-id": "req-1",
      },
    },
  );
}

describe("receivePaymentWebhook", () => {
  it("confirms the signed payment read from the API", async () => {
    const { deps, payments } = setup();
    const id = payments.approve(order);
    const response = await receivePaymentWebhook(deps, notify(id));
    expect(response.status).toBe(200);
    expect((await deps.store.getOrder("o1"))?.paymentId).toBe(id);
  });

  it.each([
    ["another secret", { secret: "nope" }],
    ["a signature for another payment", { signedId: "999" }],
  ])("answers 401 to %s", async (_, options) => {
    const { deps, payments } = setup();
    const id = payments.approve(order);
    const response = await receivePaymentWebhook(deps, notify(id, options));
    expect(response.status).toBe(401);
    expect((await deps.store.getOrder("o1"))?.status).toBe("PENDING");
  });

  it.each(["payment", "plan"])("ignores %s notifications", async (type) => {
    const { deps, payments } = setup();
    const id = payments.approve(order);
    const response = await receivePaymentWebhook(deps, notify(id, { type }));
    expect(response.status).toBe(200);
    expect((await deps.store.getOrder("o1"))?.status).toBe("PENDING");
  });

  it("looks the order up with the id as sent, though it is signed in lowercase", async () => {
    const { deps, payments } = setup();
    const lookup = vi.spyOn(payments, "getCheckout");
    const response = await receivePaymentWebhook(deps, notify("ORD01ABC"));
    expect(response.status).toBe(200);
    expect(lookup).toHaveBeenCalledWith("ORD01ABC");
  });

  it("pays once when the same notification arrives twice", async () => {
    const { deps, payments } = setup();
    const id = payments.approve(order);
    await receivePaymentWebhook(deps, notify(id));
    await deps.store.updateOrder("o1", { status: "DELIVERED" });
    deps.jobs.deliverOrder.mockClear();
    const response = await receivePaymentWebhook(deps, notify(id));
    expect(response.status).toBe(200);
    expect(deps.jobs.deliverOrder).not.toHaveBeenCalled();
  });

  it("fails loudly so Mercado Pago delivers again", async () => {
    const { deps, payments } = setup();
    deps.jobs.deliverOrder.mockRejectedValue(new Error("down"));
    const id = payments.approve(order);
    await expect(receivePaymentWebhook(deps, notify(id))).rejects.toThrow();
  });

  // order.charged_back comes as an order notification with the order's id.
  it("records a chargeback read from the order", async () => {
    const { deps, payments } = setup();
    const id = payments.approve(order);
    await receivePaymentWebhook(deps, notify(id));
    payments.change(id, {
      status: "CLOSED",
      reversal: { kind: "CHARGED_BACK", amountArs: 1000 },
    });
    const response = await receivePaymentWebhook(deps, notify(id));
    expect(response.status).toBe(200);
    expect((await deps.store.getOrder("o1"))?.reversal?.kind).toBe(
      "CHARGED_BACK",
    );
  });

  describe("chargeback notifications", () => {
    const ORDER_ID = "ORD01ABC";
    const CASE_ID = "234000062890459000";

    /** Signed with the case id; the order only comes in the body. */
    function chargeback(data: unknown, signedId = CASE_ID) {
      const manifest = `id:${signedId};request-id:req-1;ts:1700000000;`;
      const hash = createHmac("sha256", "mp-secret")
        .update(manifest)
        .digest("hex");
      return new Request(
        `https://crm.example.com/api/webhooks/mercadopago?data.id=${CASE_ID}&type=topic_chargebacks_wh`,
        {
          method: "POST",
          body: JSON.stringify({
            action: "order.charged_back",
            type: "order",
            data,
          }),
          headers: {
            "x-signature": `ts=1700000000,v1=${hash}`,
            "x-request-id": "req-1",
          },
        },
      );
    }

    /** A sale paid under an order id like Mercado Pago's, then disputed. */
    async function disputed() {
      const { deps, payments } = setup();
      const fake = payments.approve(order);
      const read = payments.getCheckout.bind(payments);
      const lookup = vi
        .spyOn(payments, "getCheckout")
        .mockImplementation((id) => read(id === ORDER_ID ? fake : id));
      await receivePaymentWebhook(deps, notify(ORDER_ID));
      payments.change(fake, {
        status: "CLOSED",
        reversal: { kind: "CHARGED_BACK", amountArs: 1000 },
      });
      return { deps, lookup };
    }

    it("records the reversal on the sale of the order in the body", async () => {
      const { deps } = await disputed();
      const response = await receivePaymentWebhook(
        deps,
        chargeback({ id: ORDER_ID }),
      );
      expect(response.status).toBe(200);
      expect((await deps.store.getOrder("o1"))?.reversal).toMatchObject({
        kind: "CHARGED_BACK",
        amountArs: 1000,
      });
    });

    it("records it once when delivered twice", async () => {
      const { deps } = await disputed();
      const record = vi.spyOn(deps.store, "recordReversal");
      await receivePaymentWebhook(deps, chargeback({ id: ORDER_ID }));
      await receivePaymentWebhook(deps, chargeback({ id: ORDER_ID }));
      expect(record).toHaveBeenCalledTimes(1);
    });

    it("fails loudly when the order cannot be read", async () => {
      const { deps, lookup } = await disputed();
      lookup.mockRejectedValue(new Error("down"));
      await expect(
        receivePaymentWebhook(deps, chargeback({ id: ORDER_ID })),
      ).rejects.toThrow("down");
    });

    it.each([
      // The shape documented for the older Payments API.
      ["names a payment only", { id: 233000061680860000, payment_id: 8196 }],
      ["carries no data", undefined],
    ])("fails loudly when the body %s", async (_, data) => {
      const { deps, lookup } = await disputed();
      lookup.mockClear();
      await expect(
        receivePaymentWebhook(deps, chargeback(data)),
      ).rejects.toThrow(CASE_ID);
      expect(lookup).not.toHaveBeenCalled();
    });

    it("answers 401 to a signature for another case", async () => {
      const { deps, lookup } = await disputed();
      lookup.mockClear();
      const response = await receivePaymentWebhook(
        deps,
        chargeback({ id: ORDER_ID }, "999"),
      );
      expect(response.status).toBe(401);
      expect(lookup).not.toHaveBeenCalled();
    });
  });

  it("is unavailable without the webhook secret", async () => {
    const { deps } = setup();
    const response = await receivePaymentWebhook(
      { ...deps, env: readEnv({}) },
      notify("1"),
    );
    expect(response.status).toBe(503);
  });
});

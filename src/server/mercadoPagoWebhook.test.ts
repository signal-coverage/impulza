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

  it("is unavailable without the webhook secret", async () => {
    const { deps } = setup();
    const response = await receivePaymentWebhook(
      { ...deps, env: readEnv({}) },
      notify("1"),
    );
    expect(response.status).toBe(503);
  });
});

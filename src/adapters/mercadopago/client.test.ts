import { describe, expect, it, vi } from "vitest";
import { createMercadoPagoClient } from "@/src/adapters/mercadopago/client";

const order = { id: "o1", amountArs: 1500, title: "Sitio web" };
const created = () =>
  Response.json(
    { id: "ORD01", checkout_url: "https://mp/checkout" },
    { status: 201 },
  );

function setup(
  response: Response | Response[],
  config: { appUrl?: string; payerEmail?: string } = {},
) {
  const queue = [response].flat();
  const fetchFn = vi.fn<typeof fetch>(async () => queue.shift()!);
  const client = createMercadoPagoClient(
    { accessToken: "token", ...config },
    fetchFn,
  );
  const request = (call = 0) => {
    const [url, init] = fetchFn.mock.calls[call];
    const headers = init!.headers as Record<string, string>;
    return {
      url: String(url),
      init: init!,
      headers,
      key: headers["X-Idempotency-Key"],
      body: () => JSON.parse(String(init!.body)),
    };
  };
  return { client, request, fetchFn };
}

describe("createCheckout", () => {
  it("creates a Checkout Pro order in ARS tied to our order", async () => {
    const { client, request } = setup(created(), {
      appUrl: "https://crm.example.com/",
    });
    expect(await client.createCheckout(order)).toEqual({
      checkoutId: "ORD01",
      url: "https://mp/checkout",
    });
    const { url, init, headers, body } = request();
    expect(url).toBe("https://api.mercadopago.com/v1/orders");
    expect(init.method).toBe("POST");
    expect(headers).toMatchObject({
      Authorization: "Bearer token",
      "Content-Type": "application/json",
    });
    expect(body()).toEqual({
      type: "online",
      processing_mode: "manual",
      total_amount: "1500.00",
      external_reference: "o1",
      expiration_time: "P7D",
      payer: { email: "pedido-o1@crm.example.com" },
      items: [{ title: "Sitio web", quantity: 1, unit_price: "1500.00" }],
    });
  });

  it.each([
    ["no app URL", undefined],
    ["a local app URL", "http://localhost:3000"],
    ["an app URL on an IP address", "http://127.0.0.1:3000"],
  ])("uses a reserved email domain with %s", async (_, appUrl) => {
    const { client, request } = setup(created(), { appUrl });
    await client.createCheckout(order);
    expect(request().body().payer.email).toBe("pedido-o1@example.com");
  });

  it("uses the configured payer email, as test orders need", async () => {
    const { client, request } = setup(created(), {
      appUrl: "https://crm.example.com",
      payerEmail: "buyer@testuser.com",
    });
    await client.createCheckout(order);
    expect(request().body().payer.email).toBe("buyer@testuser.com");
  });

  const withEmail = { ...order, payerEmail: "ana@correo.com" };
  const refused = (status = 400) => Response.json({}, { status });

  it("uses the email the client gave", async () => {
    const { client, request } = setup(created());
    await client.createCheckout(withEmail);
    expect(request().body().payer.email).toBe("ana@correo.com");
  });

  it("keeps the configured email over the client's", async () => {
    const { client, request } = setup(created(), {
      payerEmail: "buyer@testuser.com",
    });
    await client.createCheckout(withEmail);
    expect(request().body().payer.email).toBe("buyer@testuser.com");
  });

  it.each([400, 422])(
    "goes on with the placeholder when the client's email gets a %s",
    async (status) => {
      const { client, request } = setup([refused(status), created()]);
      expect(await client.createCheckout(withEmail)).toMatchObject({
        checkoutId: "ORD01",
      });
      expect(request(1).body().payer.email).toBe("pedido-o1@example.com");
      expect(request(1).key).not.toBe(request(0).key);
    },
  );

  it.each([
    ["no client email", order, {}],
    ["a configured email", withEmail, { payerEmail: "buyer@testuser.com" }],
  ])("does not ask twice about a refusal with %s", async (_, asked, config) => {
    const { client, fetchFn } = setup([refused(), created()], config);
    await expect(client.createCheckout(asked)).rejects.toThrow("400");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("does not drop the client's email when Mercado Pago is down", async () => {
    const { client, fetchFn } = setup([refused(500), created()]);
    await expect(client.createCheckout(withEmail)).rejects.toThrow("500");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("sends the same idempotency key when the same order is retried", async () => {
    const { client, request } = setup([created(), created()]);
    await client.createCheckout(order);
    await client.createCheckout(order);
    expect(request(0).key).toBe("o1");
    expect(request(1).key).toBe("o1");
  });

  it("sends another key to replace a closed checkout", async () => {
    const { client, request } = setup(created());
    await client.createCheckout({ ...order, replaces: "ORD00" });
    expect(request().key).toBe("o1-ORD00");
  });

  it("asks again with a new key when the old one cannot be reused", async () => {
    const { client, request } = setup([
      Response.json({}, { status: 409 }),
      created(),
    ]);
    expect(await client.createCheckout(order)).toMatchObject({
      checkoutId: "ORD01",
    });
    expect(request(1).key).not.toBe("o1");
    expect(request(1).key).toBeTruthy();
    expect(request(1).body()).toEqual(request(0).body());
  });

  it.each([
    ["an error", Response.json({}, { status: 400 })],
    ["no checkout link", Response.json({ id: "ORD01" }, { status: 201 })],
    ["no order id", Response.json({ checkout_url: "https://mp" })],
  ])("throws on %s", async (_, response) => {
    await expect(
      setup(response).client.createCheckout(order),
    ).rejects.toThrow();
  });
});

describe("getCheckout", () => {
  const found = (changes: Record<string, unknown> = {}) =>
    Response.json({
      id: "ORD01",
      status: "processed",
      status_detail: "accredited",
      total_amount: "1500.00",
      total_paid_amount: "1500.00",
      currency: "ARS",
      external_reference: "o1",
      ...changes,
    });

  it("maps a paid order", async () => {
    const { client, request } = setup(found());
    expect(await client.getCheckout("12/3")).toEqual({
      status: "PAID",
      amount: 1500,
      paidAmount: 1500,
      currency: "ARS",
      orderId: "o1",
    });
    expect(request().url).toBe("https://api.mercadopago.com/v1/orders/12%2F3");
  });

  it.each([
    ["created", "created", "OPEN"],
    ["processing", "pending_review_manual", "OPEN"],
    ["processing", "in_process", "OPEN"],
    ["action_required", "waiting_payment", "OPEN"],
    ["processed", "partially_refunded", "PAID"],
    ["charged_back", "in_process", "CLOSED"],
    ["something_new", "accredited", "OPEN"],
    ["failed", "rejected_by_issuer", "CLOSED"],
    ["canceled", "canceled", "CLOSED"],
    ["expired", "expired", "CLOSED"],
    ["refunded", "refunded", "CLOSED"],
  ])("reads %s / %s as %s", async (status, status_detail, expected) => {
    const { client } = setup(found({ status, status_detail }));
    expect((await client.getCheckout("ORD01"))?.status).toBe(expected);
  });

  const reversalOf = async (changes: Record<string, unknown>) =>
    (await setup(found(changes)).client.getCheckout("ORD01"))?.reversal;

  it("reports a full refund with the whole amount", async () => {
    expect(
      await reversalOf({ status: "refunded", status_detail: "refunded" }),
    ).toEqual({ kind: "REFUNDED", amountArs: 1500 });
  });

  // The order stays processed: only the detail and its refunds say so.
  it("adds up partial refunds, leaving out the ones that failed", async () => {
    expect(
      await reversalOf({
        status_detail: "partially_refunded",
        transactions: {
          refunds: [
            { amount: "100.00", status: "processed" },
            { amount: "200.40", status: "processing" },
            { amount: "900.00", status: "failed" },
          ],
        },
      }),
    ).toEqual({ kind: "PARTIAL_REFUND", amountArs: 300 });
  });

  it("reports a partial refund even when no amount comes with it", async () => {
    expect(await reversalOf({ status_detail: "partially_refunded" })).toEqual({
      kind: "PARTIAL_REFUND",
      amountArs: 0,
    });
  });

  it.each(["in_process", "settled", "reimbursed"])(
    "reports a chargeback that is %s",
    async (status_detail) => {
      expect(
        await reversalOf({ status: "charged_back", status_detail }),
      ).toEqual({ kind: "CHARGED_BACK", amountArs: 1500 });
    },
  );

  it.each([
    ["processed", "accredited"],
    ["created", "created"],
    ["canceled", "canceled"],
  ])("reports no reversal of a %s order", async (status, status_detail) => {
    expect(await reversalOf({ status, status_detail })).toBeUndefined();
  });

  it("invents no amount, currency or reference", async () => {
    const { client } = setup(Response.json({ status: "created" }));
    expect(await client.getCheckout("ORD01")).toEqual({
      status: "OPEN",
      amount: 0,
      paidAmount: 0,
      currency: "",
      orderId: null,
    });
  });

  it.each([
    ["an unknown order", Response.json({}, { status: 404 })],
    [
      "a malformed id",
      Response.json(
        { errors: [{ code: "invalid_path_param" }] },
        { status: 400 },
      ),
    ],
  ])("returns null for %s", async (_, response) => {
    expect(await setup(response).client.getCheckout("1")).toBeNull();
  });

  it.each([400, 401, 500])(
    "throws on a %s, so the webhook is retried",
    async (status) => {
      const { client } = setup(Response.json({}, { status }));
      await expect(client.getCheckout("ORD01")).rejects.toThrow();
    },
  );
});

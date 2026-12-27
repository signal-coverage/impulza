import { describe, expect, it, vi } from "vitest";
import { createMercadoPagoClient } from "@/src/adapters/mercadopago/client";

const order = { id: "o1", amountArs: 1500, title: "Sitio web" };

function setup(response: Response, appUrl?: string) {
  const fetchFn = vi.fn<typeof fetch>(async () => response);
  const client = createMercadoPagoClient(
    { accessToken: "token", appUrl },
    fetchFn,
  );
  const request = () => {
    const [url, init] = fetchFn.mock.calls[0];
    return { url: String(url), init: init! };
  };
  return { client, request };
}

describe("createPreference", () => {
  it("asks for one ARS item tied to the order", async () => {
    const { client, request } = setup(
      Response.json({ id: "pref-1", init_point: "https://mp/checkout" }),
      "https://crm.example.com/",
    );
    expect(await client.createPreference(order)).toEqual({
      preferenceId: "pref-1",
      url: "https://mp/checkout",
    });
    const { url, init } = request();
    expect(url).toBe("https://api.mercadopago.com/checkout/preferences");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ Authorization: "Bearer token" });
    expect(JSON.parse(String(init.body))).toEqual({
      items: [
        {
          id: "o1",
          title: "Sitio web",
          quantity: 1,
          unit_price: 1500,
          currency_id: "ARS",
        },
      ],
      external_reference: "o1",
      notification_url: "https://crm.example.com/api/webhooks/mercadopago",
    });
  });

  it("sends no notification URL without an app URL", async () => {
    const { client, request } = setup(
      Response.json({ id: "p", init_point: "https://mp" }),
    );
    await client.createPreference(order);
    expect(String(request().init.body)).not.toContain("notification_url");
  });

  it.each([
    ["an error", Response.json({}, { status: 400 })],
    ["no checkout link", Response.json({ id: "p" })],
  ])("throws on %s", async (_, response) => {
    await expect(setup(response).client.createPreference(order)).rejects.toThrow();
  });
});

describe("getPayment", () => {
  it("maps the payment", async () => {
    const { client, request } = setup(
      Response.json({
        status: "approved",
        transaction_amount: 1500,
        currency_id: "ARS",
        external_reference: "o1",
      }),
    );
    expect(await client.getPayment("12/3")).toEqual({
      status: "approved",
      amount: 1500,
      currency: "ARS",
      orderId: "o1",
    });
    expect(request().url).toBe(
      "https://api.mercadopago.com/v1/payments/12%2F3",
    );
  });

  it("returns null for an unknown payment", async () => {
    const { client } = setup(Response.json({}, { status: 404 }));
    expect(await client.getPayment("1")).toBeNull();
  });

  it("throws when the API fails, so the webhook is retried", async () => {
    const { client } = setup(Response.json({}, { status: 500 }));
    await expect(client.getPayment("1")).rejects.toThrow();
  });
});

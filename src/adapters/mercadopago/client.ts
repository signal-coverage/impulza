/** Checkout Pro through the Orders API. */
import type { CheckoutStatus, Payments } from "@/src/ports/payments";

const BASE_URL = "https://api.mercadopago.com";
const TIMEOUT_MS = 15_000;
/** How long a link can be paid. Without it, Mercado Pago allows one day. */
const EXPIRES_AFTER = "P7D";
const CLOSED_STATUSES = ["failed", "canceled", "expired", "refunded"];

/**
 * Orders require a payer email and we ask clients for none, so we send an
 * address made of the order id: on our host, or on a reserved domain.
 */
function placeholderEmail(orderId: string, appUrl?: string): string {
  const host = appUrl && URL.canParse(appUrl) ? new URL(appUrl).hostname : "";
  // localhost and IP addresses are no email domains.
  const usable = host.includes(".") && !/^[\d.]+$/.test(host);
  return `pedido-${orderId}@${usable ? host : "example.com"}`;
}

function statusOf(status?: string, detail?: string): CheckoutStatus {
  if (status === "processed" && detail === "accredited") return "PAID";
  return CLOSED_STATUSES.includes(status ?? "") ? "CLOSED" : "OPEN";
}

export function createMercadoPagoClient(
  config: { accessToken: string; appUrl?: string; payerEmail?: string },
  fetchFn: typeof fetch = fetch,
): Payments {
  const call = (
    path: string,
    init: RequestInit = {},
    headers: Record<string, string> = {},
  ) =>
    fetchFn(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
        ...headers,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  const failure = (what: string, status: number) =>
    new Error(`Mercado Pago ${what} failed: ${status}`);

  return {
    async createCheckout({ id, amountArs, title, replaces }) {
      const amount = amountArs.toFixed(2);
      const body = JSON.stringify({
        type: "online",
        processing_mode: "manual",
        total_amount: amount,
        external_reference: id,
        expiration_time: EXPIRES_AFTER,
        payer: {
          email: config.payerEmail ?? placeholderEmail(id, config.appUrl),
        },
        items: [{ title, quantity: 1, unit_price: amount }],
      });
      const create = (idempotencyKey: string) =>
        call(
          "/v1/orders",
          { method: "POST", body },
          { "X-Idempotency-Key": idempotencyKey },
        );

      let response = await create(replaces ? `${id}-${replaces}` : id);
      // The key is spent and its answer lost, so nobody got that link.
      if (response.status === 409) {
        response = await create(crypto.randomUUID());
      }
      if (!response.ok) throw failure("order", response.status);
      const data: { id?: string; checkout_url?: string } =
        await response.json();
      if (!data.id || !data.checkout_url) {
        throw failure("order (no link)", response.status);
      }
      return { checkoutId: data.id, url: data.checkout_url };
    },

    async getCheckout(checkoutId) {
      const response = await call(
        `/v1/orders/${encodeURIComponent(checkoutId)}`,
      );
      if (response.status === 404) return null;
      if (response.status === 400) {
        const error: { errors?: { code?: string }[] } = await response.json();
        // No order can have that id, so asking again would not help.
        if (error.errors?.[0]?.code === "invalid_path_param") return null;
      }
      if (!response.ok) throw failure("order lookup", response.status);
      const data: {
        status?: string;
        status_detail?: string;
        total_amount?: string;
        total_paid_amount?: string;
        currency?: string;
        external_reference?: string | null;
      } = await response.json();
      return {
        status: statusOf(data.status, data.status_detail),
        amount: Number(data.total_amount ?? 0),
        paidAmount: Number(data.total_paid_amount ?? 0),
        currency: data.currency ?? "",
        orderId: data.external_reference || null,
      };
    },
  };
}

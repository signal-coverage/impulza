/** Checkout Pro through the Orders API. */
import type { Checkout, CheckoutStatus, Payments } from "@/src/ports/payments";

const BASE_URL = "https://api.mercadopago.com";
const TIMEOUT_MS = 15_000;
/** How long a link can be paid. Without it, Mercado Pago allows one day. */
const EXPIRES_AFTER = "P7D";
const CLOSED_STATUSES = [
  "failed",
  "canceled",
  "expired",
  "refunded",
  "charged_back",
];
const FAILED_REFUNDS = ["failed", "canceled", "rejected"];

/**
 * Orders require a payer email. When the client gave none, we send an address
 * made of the order id: on our host, or on a reserved domain.
 */
function placeholderEmail(orderId: string, appUrl?: string): string {
  const host = appUrl && URL.canParse(appUrl) ? new URL(appUrl).hostname : "";
  // localhost and IP addresses are no email domains.
  const usable = host.includes(".") && !/^[\d.]+$/.test(host);
  return `pedido-${orderId}@${usable ? host : "example.com"}`;
}

function statusOf(status?: string, detail?: string): CheckoutStatus {
  const paid = detail === "accredited" || detail === "partially_refunded";
  if (status === "processed" && paid) return "PAID";
  return CLOSED_STATUSES.includes(status ?? "") ? "CLOSED" : "OPEN";
}

interface OrderData {
  status?: string;
  status_detail?: string;
  total_amount?: string;
  total_paid_amount?: string;
  currency?: string;
  external_reference?: string | null;
  transactions?: { refunds?: { amount?: string; status?: string }[] };
}

/** What a refund adds up to, in whole pesos. */
const refundedOf = (data: OrderData) =>
  Math.round(
    (data.transactions?.refunds ?? [])
      .filter((r) => !FAILED_REFUNDS.includes(r.status ?? ""))
      .reduce((total, r) => total + Number(r.amount ?? 0), 0),
  );

/**
 * Money going back to the client. A full refund and a chargeback show in the
 * status; a partial refund leaves the order processed.
 */
function reversalOf(data: OrderData): Checkout["reversal"] {
  const whole = Math.round(Number(data.total_amount ?? 0));
  if (data.status === "charged_back") {
    return { kind: "CHARGED_BACK", amountArs: whole };
  }
  if (data.status === "refunded") return { kind: "REFUNDED", amountArs: whole };
  if (data.status_detail === "partially_refunded") {
    return { kind: "PARTIAL_REFUND", amountArs: refundedOf(data) };
  }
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
    async createCheckout({ id, amountArs, title, replaces, payerEmail }) {
      const amount = amountArs.toFixed(2);
      const create = (email: string, idempotencyKey: string) =>
        call(
          "/v1/orders",
          {
            method: "POST",
            body: JSON.stringify({
              type: "online",
              processing_mode: "manual",
              total_amount: amount,
              external_reference: id,
              expiration_time: EXPIRES_AFTER,
              payer: { email },
              items: [{ title, quantity: 1, unit_price: amount }],
            }),
          },
          { "X-Idempotency-Key": idempotencyKey },
        );

      const ours = config.payerEmail ?? placeholderEmail(id, config.appUrl);
      const theirs = config.payerEmail ? undefined : payerEmail;
      const email = theirs ?? ours;
      const key = replaces ? `${id}-${replaces}` : id;
      let response = await create(email, key);
      // The key is spent and its answer lost, so nobody got that link.
      if (response.status === 409) {
        response = await create(email, crypto.randomUUID());
      }
      // Their address may be why it was refused: the sale goes on without it.
      if (theirs && (response.status === 400 || response.status === 422)) {
        response = await create(ours, `${key}-no-email`);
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
      const data: OrderData = await response.json();
      const reversal = reversalOf(data);
      return {
        ...(reversal && { reversal }),
        status: statusOf(data.status, data.status_detail),
        amount: Number(data.total_amount ?? 0),
        paidAmount: Number(data.total_paid_amount ?? 0),
        currency: data.currency ?? "",
        orderId: data.external_reference || null,
      };
    },
  };
}

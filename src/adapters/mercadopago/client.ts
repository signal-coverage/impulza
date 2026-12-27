import type { Payments } from "@/src/ports/payments";

const BASE_URL = "https://api.mercadopago.com";
const TIMEOUT_MS = 15_000;

export function createMercadoPagoClient(
  config: { accessToken: string; appUrl?: string },
  fetchFn: typeof fetch = fetch,
): Payments {
  const call = (path: string, init: RequestInit = {}) =>
    fetchFn(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  const failure = (what: string, status: number) =>
    new Error(`Mercado Pago ${what} failed: ${status}`);

  return {
    async createPreference({ id, amountArs, title }) {
      const appUrl = config.appUrl?.replace(/\/+$/, "");
      const response = await call("/checkout/preferences", {
        method: "POST",
        body: JSON.stringify({
          items: [
            {
              id,
              title,
              quantity: 1,
              unit_price: amountArs,
              currency_id: "ARS",
            },
          ],
          external_reference: id,
          ...(appUrl && {
            notification_url: `${appUrl}/api/webhooks/mercadopago`,
          }),
        }),
      });
      if (!response.ok) throw failure("preference", response.status);
      const data: { id?: string; init_point?: string } = await response.json();
      if (!data.id || !data.init_point) {
        throw failure("preference (no link)", response.status);
      }
      return { preferenceId: data.id, url: data.init_point };
    },

    async getPayment(id) {
      const response = await call(`/v1/payments/${encodeURIComponent(id)}`);
      if (response.status === 404) return null;
      if (!response.ok) throw failure("payment lookup", response.status);
      const data: {
        status?: string;
        transaction_amount?: number;
        currency_id?: string;
        external_reference?: string | null;
      } = await response.json();
      return {
        status: data.status ?? "unknown",
        amount: data.transaction_amount ?? 0,
        currency: data.currency_id ?? "",
        orderId: data.external_reference || null,
      };
    },
  };
}

import { verifyMercadoPagoSignature } from "@/src/adapters/mercadopago/signature";
import { confirmPayment } from "@/src/application/confirmPayment";
import type { Jobs } from "@/src/ports/jobs";
import type { Payments } from "@/src/ports/payments";
import type { Store } from "@/src/ports/store";
import type { Env } from "@/src/server/env";

const answer = (status: number) => new Response(null, { status });

/**
 * Only the signed payment id is taken from the notification. A failure throws,
 * so Mercado Pago delivers again; confirming is idempotent.
 */
export async function receivePaymentWebhook(
  deps: { env: Env; store: Store; payments: Payments; jobs: Jobs },
  request: Request,
): Promise<Response> {
  const secret = deps.env.mercadoPagoWebhookSecret;
  if (!secret) return answer(503);
  const query = new URL(request.url).searchParams;
  const dataId = query.get("data.id");
  const signed = verifyMercadoPagoSignature({
    signature: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId,
    secret,
  });
  if (!signed) return answer(401);
  if (query.get("type") === "payment") await confirmPayment(deps, dataId!);
  return answer(200);
}

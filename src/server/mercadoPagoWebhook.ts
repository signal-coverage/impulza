import { verifyMercadoPagoSignature } from "@/src/adapters/mercadopago/signature";
import { confirmPayment } from "@/src/application/confirmPayment";
import { NotConfiguredError } from "@/src/ports/errors";
import type { Clock } from "@/src/ports/clock";
import type { Jobs } from "@/src/ports/jobs";
import type { Payments } from "@/src/ports/payments";
import type { Store } from "@/src/ports/store";
import type { Env } from "@/src/server/env";

const answer = (status: number) => new Response(null, { status });

/**
 * A chargeback notification is signed with its own id and carries the order in
 * the body. The body is not signed, so it only says which order to read back.
 */
async function chargedBackOrderId(
  request: Request,
  signedId: string,
): Promise<string> {
  const body: { data?: { id?: unknown } } | null = await request.json();
  const id = body?.data?.id;
  if (typeof id !== "string" || !id.startsWith("ORD")) {
    throw new Error(`Chargeback ${signedId} names no order`);
  }
  return id;
}

/**
 * Only an order id is taken from the notification, and everything about it is
 * read from Mercado Pago. A failure throws, so Mercado Pago delivers again;
 * confirming is idempotent.
 */
export async function receivePaymentWebhook(
  deps: {
    env: Env;
    store: Store;
    payments: Payments;
    jobs: Jobs;
    clock: Clock;
  },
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
  const type = query.get("type");
  try {
    if (type === "order") await confirmPayment(deps, dataId!);
    if (type === "topic_chargebacks_wh") {
      await confirmPayment(deps, await chargedBackOrderId(request, dataId!));
    }
  } catch (error) {
    // Without the token the order cannot be read: they deliver it again.
    if (error instanceof NotConfiguredError) return answer(503);
    throw error;
  }
  return answer(200);
}

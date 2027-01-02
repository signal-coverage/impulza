import { parseWhatsAppPayload } from "@/src/adapters/whatsapp/payload";
import { verifyMetaSignature } from "@/src/adapters/whatsapp/signature";
import { receiveMessage } from "@/src/application/receiveMessage";
import { recordDeliveryFailure } from "@/src/application/recordDeliveryFailure";
import { pendingReply } from "@/src/application/replyQueue";
import type { Clock } from "@/src/ports/clock";
import type { Jobs } from "@/src/ports/jobs";
import type { Messenger } from "@/src/ports/messenger";
import type { Store } from "@/src/ports/store";
import type { Env } from "@/src/server/env";

const answer = (status: number, body: string | null = null) =>
  new Response(body, { status });

/** Meta's subscription check. */
export function verifyWebhook(env: Env, request: Request): Response {
  if (!env.whatsappVerifyToken) return answer(503);
  const query = new URL(request.url).searchParams;
  const valid =
    query.get("hub.mode") === "subscribe" &&
    query.get("hub.verify_token") === env.whatsappVerifyToken;
  return valid ? answer(200, query.get("hub.challenge")) : answer(403);
}

/** A failure answers 500 so Meta delivers again; every step is idempotent. */
export async function receiveWebhook(
  deps: {
    env: Env;
    store: Store;
    clock: Clock;
    jobs: Jobs;
    messenger: Messenger;
  },
  request: Request,
): Promise<Response> {
  const secret = deps.env.whatsappAppSecret;
  if (!secret) return answer(503);
  const body = new Uint8Array(await request.arrayBuffer());
  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyMetaSignature(body, signature, secret)) return answer(401);

  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return answer(400);
  }

  const { messages, failures } = parseWhatsAppPayload(payload);
  for (const failure of failures) await recordDeliveryFailure(deps, failure);
  for (const message of messages) {
    const received = await receiveMessage(deps, message);
    // Null on a redelivery: queue again if the first queueing failed.
    const waiting = received?.reply
      ? received
      : await pendingReply(deps.store, message.externalId);
    if (waiting) {
      await deps.jobs.inboundMessage(waiting.businessId, waiting.messageId);
    }
  }
  return answer(200);
}

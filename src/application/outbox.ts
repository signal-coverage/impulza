import { renderFirstMessage } from "@/src/domain/messages";
import type { Business, Message, MessageAuthor } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import { NotConfiguredError } from "@/src/ports/errors";
import type { Messenger, SendResult } from "@/src/ports/messenger";
import type { Store } from "@/src/ports/store";

const WINDOW_MS = 24 * 60 * 60_000;

export type OutboundMessage =
  | { kind: "TEMPLATE"; params: [string, string] }
  | { kind: "TEXT"; body: string };

export type SendOutcome =
  | SendResult
  | {
      ok: false;
      reason: "PAUSED" | "OPTED_OUT" | "WINDOW_CLOSED" | "ALREADY_SENT";
    };

type Deps = { store: Store; messenger: Messenger; clock: Clock };

const refused = (
  reason: Extract<SendOutcome, { ok: false }>["reason"],
): SendOutcome => ({ ok: false, reason });

/** A first message that left, or may have left. */
const blocksTemplate = (message: Message) =>
  message.status === "SENDING" || message.status === "SENT";

async function hasFirstMessage(
  store: Store,
  businessId: string,
  exceptId?: string,
): Promise<boolean> {
  const templates = await store.listMessages({
    businessId,
    direction: "OUT",
    kind: "TEMPLATE",
  });
  return templates.some((m) => m.id !== exceptId && blocksTemplate(m));
}

/**
 * Records the message before it is sent. Returns null when another call holds
 * or has used the business's only first message.
 */
async function record(
  deps: Deps,
  businessId: string,
  msg: OutboundMessage,
  author: MessageAuthor,
): Promise<Message | null> {
  const { store, clock } = deps;
  const template = msg.kind === "TEMPLATE";
  const saved = await store.insertMessage({
    businessId,
    direction: "OUT",
    author,
    kind: msg.kind,
    // The business name is Maps content, which is never stored.
    body: template
      ? renderFirstMessage(["[nombre del negocio]", msg.params[1]])
      : msg.body,
    // The unique externalId makes the claim atomic across processes.
    externalId: template ? `claim:${businessId}` : null,
    status: "SENDING",
    createdAt: clock.now(),
  });
  // Another call may have finished between the first check and this claim.
  if (saved && template && (await hasFirstMessage(store, businessId, saved.id))) {
    await store.updateMessage(saved.id, {
      status: "FAILED",
      externalId: null,
    });
    return null;
  }
  return saved;
}

/** The only way a message reaches a client. */
export async function sendToBusiness(
  deps: Deps,
  business: Business,
  msg: OutboundMessage,
  author: MessageAuthor,
): Promise<SendOutcome> {
  const { store, messenger, clock } = deps;
  const settings = await store.getSettings();
  if (settings.paused) return refused("PAUSED");
  const { phone } = business;
  if (!phone) return refused("REJECTED");
  if (await store.isOptedOut(phone)) return refused("OPTED_OUT");

  if (msg.kind === "TEXT") {
    const inbound = await store.listMessages({
      businessId: business.id,
      direction: "IN",
    });
    const last = inbound.at(-1);
    if (!last || clock.now().getTime() - last.createdAt.getTime() >= WINDOW_MS) {
      return refused("WINDOW_CLOSED");
    }
  } else if (await hasFirstMessage(store, business.id)) {
    return refused("ALREADY_SENT");
  }

  const saved = await record(deps, business.id, msg, author);
  if (!saved) return refused("ALREADY_SENT");

  const fail = () =>
    store.updateMessage(saved.id, { status: "FAILED", externalId: null });
  const to = settings.testRecipient ?? phone;
  let result: SendResult;
  try {
    result =
      msg.kind === "TEMPLATE"
        ? await messenger.sendTemplate(to, msg.params)
        : await messenger.sendText(to, msg.body);
  } catch (error) {
    // Without credentials nothing was sent, so the number stays available.
    if (error instanceof NotConfiguredError) {
      await fail();
      throw error;
    }
    // Unknown outcome: stays SENDING, which blocks another first message.
    console.warn("Send with unknown outcome", error);
    return refused("TRANSIENT");
  }

  if (result.ok) {
    await store.updateMessage(saved.id, {
      status: "SENT",
      externalId: result.externalId,
    });
  } else {
    await fail();
  }
  return result;
}

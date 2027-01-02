import { createTemplates, type Templates } from "@/src/application/templates";
import { farewellMessage, isFarewell } from "@/src/domain/farewell";
import { isInbound } from "@/src/domain/inbound";
import { renderTemplate } from "@/src/domain/messages";
import {
  countSentToday,
  followUpDue,
  followUpShare,
  mayHaveLeft,
  purposeOf,
  resumeState,
  templatesFor,
  windowOpen,
} from "@/src/domain/recontact";
import { startOfArgentinaDay } from "@/src/domain/schedule";
import type {
  Business,
  Message,
  MessageAuthor,
  Settings,
  TemplatePurpose,
} from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import { NotConfiguredError } from "@/src/ports/errors";
import type { Messenger, SendResult } from "@/src/ports/messenger";
import type { Store } from "@/src/ports/store";

export type OutboundMessage =
  | { kind: "TEMPLATE"; purpose?: TemplatePurpose; params: [string] }
  | {
      kind: "TEXT";
      body: string;
      /**
       * The client message Zoe is answering. Only for a number that had opted
       * out before writing it: nothing else may reach one.
       */
      replyTo?: string;
    };

export type SendOutcome =
  | SendResult
  | {
      ok: false;
      reason:
        | "PAUSED"
        | "OPTED_OUT"
        | "WINDOW_CLOSED"
        | "ALREADY_SENT"
        | "NOT_DUE"
        | "CAP_REACHED";
    };

export interface OutboxDeps {
  store: Store;
  messenger: Messenger;
  clock: Clock;
  /** Without it, the chosen or default templates with their known text. */
  templates?: Templates;
}

type Refusal = Extract<SendOutcome, { ok: false }>["reason"];

const refused = (reason: Refusal): SendOutcome => ({ ok: false, reason });

/** Why this template may not be sent now, from the business's history. */
function templateRefusal(
  business: Business,
  messages: Message[],
  purpose: TemplatePurpose,
  settings: Settings,
  now: Date,
): Refusal | null {
  const context = { now, testRecipient: settings.testRecipient };
  // Outreach is for businesses we found, not for those who came to us.
  if (isInbound(business)) return "NOT_DUE";
  if (purpose === "FIRST") {
    return templatesFor(messages, "FIRST").some(mayHaveLeft)
      ? "ALREADY_SENT"
      : null;
  }
  if (purpose === "FOLLOW_UP") {
    return settings.followUpEnabled && followUpDue(business, messages, context)
      ? null
      : "NOT_DUE";
  }
  const state = resumeState(business, messages, context);
  if (state === "USED") return "ALREADY_SENT";
  return state === "READY" ? null : "NOT_DUE";
}

/** Whether today still has room for one more that is not a first message. */
async function capReached(
  { store, clock }: OutboxDeps,
  purpose: TemplatePurpose,
  { dailyCap }: Settings,
): Promise<boolean> {
  const now = clock.now();
  const today = await store.listMessages({
    direction: "OUT",
    kind: "TEMPLATE",
    since: startOfArgentinaDay(now),
  });
  if (countSentToday(today, now) >= dailyCap) return true;
  if (purpose !== "FOLLOW_UP") return false;
  const followUps = today.filter((m) => purposeOf(m) === "FOLLOW_UP");
  return countSentToday(followUps, now) >= followUpShare(dailyCap);
}

/** One key per message that may exist only once, held while it is sent. */
function claimKey(
  businessId: string,
  purpose: TemplatePurpose,
  messages: Message[],
): string {
  if (purpose === "FIRST") return `claim:${businessId}`;
  if (purpose === "FOLLOW_UP") return `claim:follow-up:${businessId}`;
  // Per quiet period, so a send that never confirmed does not block the next.
  const last = messages.filter((m) => m.direction === "IN").at(-1);
  return `claim:resume:${businessId}:${last?.createdAt.getTime()}`;
}

/**
 * Records the message before it is sent. Returns null when another call holds
 * or has used this template for the business.
 */
async function record(
  deps: OutboxDeps,
  business: Business,
  message: Pick<Message, "author" | "kind" | "body" | "purpose" | "test">,
  claim: {
    key: string;
    stillAllowed: (others: Message[]) => boolean;
  } | null,
): Promise<Message | null> {
  const { store, clock } = deps;
  const saved = await store.insertMessage({
    ...message,
    businessId: business.id,
    direction: "OUT",
    // The unique externalId makes the claim atomic across processes.
    externalId: claim?.key ?? null,
    status: "SENDING",
    createdAt: clock.now(),
  });
  if (!saved || !claim) return saved;
  // Another call may have finished between the first check and this claim.
  const messages = await store.listMessages({ businessId: business.id });
  if (claim.stillAllowed(messages.filter((m) => m.id !== saved.id))) {
    return saved;
  }
  await store.updateMessage(saved.id, { status: "FAILED", externalId: null });
  return null;
}

/**
 * Hands a recorded message to WhatsApp and notes how it went. It throws only
 * when nothing can be sent at all.
 */
async function deliver(
  store: Store,
  { id }: Message,
  send: () => Promise<SendResult>,
): Promise<SendResult> {
  const fail = () =>
    store.updateMessage(id, { status: "FAILED", externalId: null });
  let result: SendResult;
  try {
    result = await send();
  } catch (error) {
    // Without credentials nothing was sent, so the number stays available.
    if (error instanceof NotConfiguredError) {
      await fail();
      throw error;
    }
    // Unknown outcome: stays SENDING, which blocks sending it again.
    console.warn("Send with unknown outcome", error);
    return { ok: false, reason: "TRANSIENT" };
  }

  if (result.ok) {
    await store.updateMessage(id, {
      status: "SENT",
      externalId: result.externalId,
    });
  } else {
    await fail();
  }
  return result;
}

/**
 * Says goodbye to a business that just opted out, once. It is the only thing we
 * write to an opted-out number unasked, and it never breaks the caller.
 */
export async function sendFarewell(
  deps: OutboxDeps & { env?: { appUrl?: string } },
  businessId: string,
): Promise<void> {
  const { store, messenger, clock } = deps;
  try {
    const settings = await store.getSettings();
    const business = await store.getBusiness(businessId);
    if (settings.paused || !business?.phone) return;
    const messages = await store.listMessages({ businessId });
    if (!windowOpen(messages, clock.now())) return;
    const said = messages.some(
      (m) =>
        m.direction === "OUT" && m.status !== "FAILED" && isFarewell(m.body),
    );
    if (said) return;

    const body = farewellMessage(deps.env?.appUrl);
    const saved = await record(
      deps,
      business,
      {
        author: "SYSTEM",
        kind: "TEXT",
        body,
        ...(settings.testRecipient ? { test: true as const } : {}),
      },
      { key: `claim:farewell:${businessId}`, stillAllowed: () => true },
    );
    if (!saved) return;
    const to = settings.testRecipient ?? business.phone;
    await deliver(store, saved, () => messenger.sendText(to, body));
  } catch (error) {
    console.warn("Could not send the farewell", businessId, error);
  }
}

/** The only way a conversation message or template reaches a client. */
export async function sendToBusiness(
  deps: OutboxDeps,
  business: Business,
  msg: OutboundMessage,
  author: MessageAuthor,
): Promise<SendOutcome> {
  const { store, messenger, clock } = deps;
  const settings = await store.getSettings();
  if (settings.paused) return refused("PAUSED");
  const { phone } = business;
  if (!phone) return refused("REJECTED");
  const messages = await store.listMessages({ businessId: business.id });
  // Zoe may answer a client who wrote again; nobody starts a conversation.
  const answersThem =
    msg.kind === "TEXT" &&
    author === "AGENT" &&
    msg.replyTo !== undefined &&
    messages.filter((m) => m.direction === "IN").at(-1)?.id === msg.replyTo;
  if (!answersThem && (await store.isOptedOut(phone))) {
    return refused("OPTED_OUT");
  }

  const test = settings.testRecipient ? ({ test: true } as const) : {};
  const to = settings.testRecipient ?? phone;
  let saved: Message | null;
  let send: () => Promise<SendResult>;

  if (msg.kind === "TEXT") {
    if (!windowOpen(messages, clock.now())) return refused("WINDOW_CLOSED");
    saved = await record(
      deps,
      business,
      { author, kind: "TEXT", body: msg.body, ...test },
      null,
    );
    send = () => messenger.sendText(to, msg.body);
  } else {
    const purpose = msg.purpose ?? "FIRST";
    const refusal = (history: Message[]) =>
      templateRefusal(business, history, purpose, settings, clock.now());
    const reason = refusal(messages);
    if (reason) return refused(reason);
    // First messages are counted by the run that sends them.
    if (purpose !== "FIRST" && (await capReached(deps, purpose, settings))) {
      return refused("CAP_REACHED");
    }

    const templates = deps.templates ?? createTemplates({ clock: deps.clock });
    const { name, language, text } = await templates.forSending(
      settings,
      purpose,
    );
    saved = await record(
      deps,
      business,
      {
        author,
        kind: "TEMPLATE",
        purpose,
        // The business name is Maps content, which is never stored.
        body: renderTemplate(text, "[nombre del negocio]"),
        ...test,
      },
      {
        key: claimKey(business.id, purpose, messages),
        stillAllowed: (others) => !refusal(others),
      },
    );
    send = () => messenger.sendTemplate(to, { name, language }, msg.params);
  }
  if (!saved) return refused("ALREADY_SENT");

  return deliver(store, saved, send);
}

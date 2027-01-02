/**
 * Answers a client message with the sales agent. Running it twice for the same
 * message sends one reply, and it never sends what it cannot stand behind.
 *
 * This is the only way a client's words reach a model, so the limits on who is
 * answered, how often and how much is shown are all applied here.
 */
import { advanceBusiness } from "@/src/application/advanceBusiness";
import { appBaseUrl } from "@/src/application/appUrl";
import { createAgentTools } from "@/src/application/agentTools";
import { storeClientPhotos } from "@/src/application/clientPhotos";
import {
  handOffToOwner,
  type OwnerAlerts,
  type ReplyFailure,
} from "@/src/application/ownerAlerts";
import { sendToBusiness } from "@/src/application/outbox";
import {
  clip,
  DAY_MS,
  INBOUND_LIMITS,
  MAX_CLASSIFY_CHARS,
  MAX_MESSAGE_CHARS,
  MAX_REDIRECTS_PER_DAY,
  MAX_REPLY_CHARS,
  OFF_TOPIC_REDIRECT,
  overLimit,
  recentWithin,
  REPLY_LIMITS,
} from "@/src/domain/aiLimits";
import type { Missing } from "@/src/domain/capability";
import {
  awaitingEmail,
  declinesEmail,
  EMAIL_QUESTION,
} from "@/src/domain/payerEmail";
import { quoteReply } from "@/src/domain/services";
import { priceFor } from "@/src/domain/price";
import type { Business, Message, Settings } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { FileStorage } from "@/src/ports/files";
import { NotConfiguredError, TransientAiError } from "@/src/ports/errors";
import type { Messenger } from "@/src/ports/messenger";
import type { Payments } from "@/src/ports/payments";
import type { SalesAi } from "@/src/ports/salesAi";
import type { Store } from "@/src/ports/store";

interface Deps {
  store: Store;
  clock: Clock;
  messenger: Messenger;
  ai: SalesAi;
  files: FileStorage;
  payments: Payments;
  env: { production: boolean; appUrl?: string };
  alerts?: OwnerAlerts;
  /** What their missing keys turn off. */
  missing?(settings: Settings): Missing;
}

const LINK = /(?:https?:\/\/|www\.)[^\s<>()]+/gi;

const isPending = (m: Message) =>
  m.direction === "IN" && m.status === "RECEIVED";

async function hasOptedOut(store: Store, business: Business) {
  if (business.state === "OPTED_OUT") return true;
  return Boolean(business.phone && (await store.isOptedOut(business.phone)));
}

/**
 * `wasOptedOut` is how the turn started: a client who had opted out wrote again
 * on their own, while one who opts out meanwhile gets nothing more.
 */
async function mayAnswer(
  store: Store,
  business: Business,
  wasOptedOut: boolean,
): Promise<boolean> {
  if (business.handoff) return false;
  return wasOptedOut || !(await hasOptedOut(store, business));
}

/** Unanswered client messages, oldest first. */
async function pendingOf(store: Store, businessId: string) {
  const inbound = await store.listMessages({ businessId, direction: "IN" });
  return inbound.filter(isPending);
}

/** Whether our first message reached them, or they started the chat. */
async function wasContacted(store: Store, businessId: string) {
  const templates = await store.listMessages({
    businessId,
    direction: "OUT",
    kind: "TEMPLATE",
  });
  return templates.some((m) => m.status === "SENT" || m.status === "SENDING");
}

/** Whether the chat has used up what the agent may spend on it. */
function exhausted(messages: Message[], now: Date): boolean {
  const received = messages.filter((m) => m.direction === "IN");
  const replied = messages.filter((m) => m.author === "AGENT");
  return (
    overLimit(
      received.map((m) => m.createdAt),
      now,
      INBOUND_LIMITS,
    ) ||
    // Counting the reply about to be written.
    overLimit([...replied.map((m) => m.createdAt), now], now, REPLY_LIMITS)
  );
}

function redirectsToday(messages: Message[], now: Date): number {
  return messages.filter(
    (m) =>
      m.author === "AGENT" &&
      m.body === OFF_TOPIC_REDIRECT &&
      now.getTime() - m.createdAt.getTime() < DAY_MS,
  ).length;
}

const shown = (message: Message): Message => ({
  ...message,
  body: clip(message.body, MAX_MESSAGE_CHARS),
});

/** The links this business was already given. */
async function knownLinks(deps: Deps, businessId: string): Promise<string[]> {
  const base = appBaseUrl(deps.env);
  const [previews, orders] = await Promise.all([
    deps.store.listPreviews(businessId),
    deps.store.listOrders({ businessId }),
  ]);
  return [
    // Our website, which the farewell gives.
    base,
    `${base}/`,
    ...previews.map((preview) => `${base}/p/${preview.token}`),
    ...orders.flatMap((order) => order.paymentUrl ?? []),
  ];
}

const linksIn = (text: string) =>
  (text.match(LINK) ?? []).map((link) => link.replace(/[.,;:!?"'»]+$/, ""));

/**
 * Tells the owner of a message that every later try left unanswered, unless it
 * was answered or taken over meanwhile.
 */
export async function giveUpReply(
  deps: { store: Store; alerts?: OwnerAlerts },
  businessId: string,
  messageId: string,
): Promise<void> {
  const message = await deps.store.getMessage(messageId);
  if (message?.businessId !== businessId || !isPending(message)) return;
  const business = await deps.store.getBusiness(businessId);
  if (!business || business.handoff) return;
  await deps.alerts?.send({
    kind: "REPLY_FAILED",
    businessId,
    reason: "AI_UNAVAILABLE",
  });
}

export async function handleReply(
  deps: Deps,
  businessId: string,
  messageId: string,
  /**
   * With `retryTransient` the caller runs this again later, so a passing
   * failure of the provider is thrown to it instead of reported.
   */
  { retryTransient = false }: { retryTransient?: boolean } = {},
): Promise<void> {
  const { store, clock, ai } = deps;
  const message = await store.getMessage(messageId);
  if (!message || message.businessId !== businessId || !isPending(message)) {
    return;
  }
  const business = await store.getBusiness(businessId);
  if (!business) return;
  const wasOptedOut = await hasOptedOut(store, business);
  if (!(await mayAnswer(store, business, wasOptedOut))) return;

  const pending = await pendingOf(store, businessId);
  // A newer message answers this one too.
  if (pending.at(-1)?.id !== messageId) return;
  const settings = await store.getSettings();
  if (settings.paused) return;

  const markPending = async (status: "HANDLED" | "RECEIVED") => {
    for (const { id } of pending) await store.updateMessage(id, { status });
  };
  const handOff = () => handOffToOwner(deps, businessId);
  // A technical failure leaves the chat to Zoe and the messages waiting, so the
  // next one is answered together with them.
  const report = async (reason: ReplyFailure) => {
    await deps.alerts?.send({ kind: "REPLY_FAILED", businessId, reason });
  };

  const missing = deps.missing?.(settings);
  if (missing?.reply.length) return report("NO_AI_KEY");

  const { tools, result } = createAgentTools(deps, businessId);
  let text: string;
  try {
    await storeClientPhotos(deps, businessId, pending);
    // Photo captions are the client's words too.
    const said = pending
      .filter((m) => m.body)
      .map((m) => shown(m).body)
      .join("\n");
    const thread = await store.listMessages({ businessId });
    const answeringEmail = awaitingEmail(
      thread.filter((m) => !pending.some((p) => p.id === m.id)),
    );
    // The classifier sees the words alone, with no idea that we asked for an
    // email: a "no" or a bare address would not read as what it is.
    let intent =
      said && !(answeringEmail && declinesEmail(said))
        ? await ai.classify(clip(said, MAX_CLASSIFY_CHARS))
        : "OTHER";
    if (answeringEmail && intent === "OFF_TOPIC") intent = "OTHER";
    if (intent === "HUMAN") return handOff();
    if (intent === "OPT_OUT") {
      await tools.markOptOut();
      return markPending("HANDLED");
    }

    // Nothing could be sent, so no reply is worth writing. After opting out.
    if (missing?.send.length) return report("NO_SEND_KEY");

    // Checked after classifying: the message over a limit can still opt out.
    const messages = await store.listMessages({ businessId });
    const now = clock.now();
    if (exhausted(messages, now)) return handOff();

    if (intent === "OFF_TOPIC") {
      if (redirectsToday(messages, now) >= MAX_REDIRECTS_PER_DAY) {
        return handOff();
      }
      text = OFF_TOPIC_REDIRECT;
    } else {
      const current = await store.getBusiness(businessId);
      if (!current) return;
      const earlier = messages.filter(
        (m) => m.status !== "FAILED" && !pending.some((p) => p.id === m.id),
      );
      text = await ai.reply({
        business: current,
        history: recentWithin([...earlier, ...pending].map(shown)),
        priceArs: priceFor(business.offer, settings),
        findings: (await store.getAudit(businessId))?.findings ?? [],
        clientWroteFirst: !(await wasContacted(store, businessId)),
        style: settings.replyStyle,
        tools,
      });
    }
  } catch (error) {
    console.warn("The sales agent failed", businessId, error);
    const { askedQuote, handedOff, optedOut } = result();
    // A quoted service is the owner's, however the turn ended.
    if (askedQuote) return handOff();
    if (handedOff || optedOut) return;
    // Nothing was sent or claimed, and the tools can run again.
    if (retryTransient && error instanceof TransientAiError) throw error;
    return report("AI_ERROR");
  }

  const made = result();
  if (made.optedOut) return markPending("HANDLED");
  // A quoted service is told to the client even when the chat was handed off.
  if (made.handedOff && !made.askedQuote) return;
  if (made.failed && !made.askedQuote) return report("AI_ERROR");
  // Things may have changed while the agent was thinking.
  const fresh = await store.getBusiness(businessId);
  if (!fresh) return;
  // A handoff of this very turn does not silence the quote message.
  const current = made.handedOff ? { ...fresh, handoff: false } : fresh;
  if (!(await mayAnswer(store, current, wasOptedOut))) return;
  if ((await pendingOf(store, businessId)).at(-1)?.id !== messageId) return;

  // Our own words: the model does not get to ask for personal data its way.
  const ours = made.askedQuote
    ? quoteReply((await store.getSettings()).quoteMessage)
    : made.askEmail
      ? EMAIL_QUESTION
      : null;
  let body = ours ?? text.trim();
  const unusable = async () => {
    if (made.askedQuote) await handOff();
    await report("BAD_REPLY");
  };
  if (!body || body.length > MAX_REPLY_CHARS) return unusable();
  // A link written by the model could point anywhere.
  const known = await knownLinks(deps, businessId);
  // Our own words may carry the owner's links.
  if (!ours && linksIn(body).some((link) => !known.includes(link))) {
    return unusable();
  }
  for (const link of [made.previewUrl, made.paymentUrl]) {
    if (link && !body.includes(link)) body = `${body}\n${link}`;
  }

  // Claimed before sending: a crash here must not end in two replies.
  await markPending("HANDLED");
  let outcome;
  try {
    outcome = await sendToBusiness(
      deps,
      fresh,
      { kind: "TEXT", body, ...(wasOptedOut && { replyTo: messageId }) },
      "AGENT",
    );
  } catch (error) {
    if (!(error instanceof NotConfiguredError)) throw error;
    outcome = { ok: false, reason: "REJECTED" } as const;
  }
  if (outcome.ok) {
    if (made.previewUrl) {
      await advanceBusiness(store, businessId, "PREVIEW_SENT");
    }
    if (made.askedQuote) await handOff();
    return;
  }
  if (outcome.reason === "PAUSED") return markPending("RECEIVED");
  if (outcome.reason === "OPTED_OUT") return;
  // A send nobody confirmed may have left: answering again could say it twice.
  const unconfirmed = (
    await store.listMessages({ businessId, direction: "OUT" })
  ).some((m) => m.status === "SENDING" && m.body === body);
  if (!unconfirmed) await markPending("RECEIVED");
  if (made.askedQuote) await handOff();
  await report("NOT_SENT");
}

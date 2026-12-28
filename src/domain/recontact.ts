/**
 * Who may be written to again with an approved template, and when. Pause and
 * opt-outs are not decided here: the outbox checks them for every message.
 */
import { asksForDeletion } from "@/src/domain/deletionRequest";
import { startOfArgentinaDay } from "@/src/domain/schedule";
import type { Business, Message, TemplatePurpose } from "@/src/domain/types";

const DAY_MS = 24 * 60 * 60_000;

/** WhatsApp takes free text only this long after the client's last message. */
export const WINDOW_MS = DAY_MS;

/** Days after the first message from which the one follow-up may go. */
export const FOLLOW_UP_AFTER_DAYS = 4;
/** Later than this, "a few days ago" would not be true. */
export const FOLLOW_UP_UNTIL_DAYS = 14;

/**
 * Of the daily cap, how many may be follow-ups, so new businesses are still
 * contacted. Both count against the same cap.
 */
export function followUpShare(dailyCap: number): number {
  return Math.max(1, Math.floor(dailyCap / 2));
}

export const purposeOf = (message: Message): TemplatePurpose =>
  message.purpose ?? "FIRST";

/** It left, or may have left. */
export const mayHaveLeft = ({ status }: Message) =>
  status === "SENT" || status === "SENDING";

/** Meta took it, even if it failed to arrive afterwards. */
const wasAccepted = (message: Message) =>
  mayHaveLeft(message) ||
  (message.status === "FAILED" && message.externalId !== null);

export function templatesFor(
  messages: Message[],
  purpose: TemplatePurpose,
): Message[] {
  return messages.filter(
    (m) =>
      m.direction === "OUT" &&
      m.kind === "TEMPLATE" &&
      purposeOf(m) === purpose,
  );
}

/** What counts against the daily cap. */
export function countSentToday(messages: Message[], now: Date): number {
  const since = startOfArgentinaDay(now);
  return messages.filter(
    (m) =>
      m.direction === "OUT" &&
      m.kind === "TEMPLATE" &&
      m.createdAt >= since &&
      mayHaveLeft(m),
  ).length;
}

const lastInbound = (messages: Message[]) =>
  messages
    .filter((m) => m.direction === "IN")
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .at(-1);

export function windowOpen(messages: Message[], now: Date): boolean {
  const last = lastInbound(messages);
  return Boolean(last && now.getTime() - last.createdAt.getTime() < WINDOW_MS);
}

export interface RecontactContext {
  now: Date;
  testRecipient: string | null;
}

/** Calendar days in Argentina, so the hour of the daily run does not matter. */
const daysBetween = (from: Date, to: Date) =>
  Math.round(
    (startOfArgentinaDay(to).getTime() - startOfArgentinaDay(from).getTime()) /
      DAY_MS,
  );

/**
 * A business that was sent the first message and never wrote gets one follow-up
 * in its life. `messages` are all of its messages.
 */
export function followUpDue(
  business: Business,
  messages: Message[],
  { now, testRecipient }: RecontactContext,
): boolean {
  if (business.state !== "CONTACTED") return false;
  if (business.handoff || !business.phone) return false;
  if (messages.some((m) => m.direction === "IN")) return false;
  if (templatesFor(messages, "FOLLOW_UP").some(wasAccepted)) return false;

  // A test send never reached the business: it is not told "we wrote to you".
  const sent = templatesFor(messages, "FIRST").find(
    (m) => m.status === "SENT" && (testRecipient !== null || !m.test),
  );
  if (!sent) return false;
  const days = daysBetween(sent.createdAt, now);
  return days >= FOLLOW_UP_AFTER_DAYS && days <= FOLLOW_UP_UNTIL_DAYS;
}

/**
 * Whether the owner may resume a chat the client had joined and left, once per
 * quiet period: READY, USED, or null when it does not apply.
 */
export function resumeState(
  business: Business,
  messages: Message[],
  { now, testRecipient }: RecontactContext,
): "READY" | "USED" | null {
  if (business.state !== "REPLIED" && business.state !== "PREVIEW_SENT") {
    return null;
  }
  if (!business.phone || windowOpen(messages, now)) return null;
  const last = lastInbound(messages);
  if (!last) return null;
  // They are owed a deletion, not another message.
  if (messages.some((m) => m.direction === "IN" && asksForDeletion(m.body))) {
    return null;
  }
  const first = templatesFor(messages, "FIRST").filter(mayHaveLeft);
  if (!first.some((m) => testRecipient !== null || !m.test)) return null;

  const used = templatesFor(messages, "RESUME").some(
    (m) => m.createdAt >= last.createdAt && wasAccepted(m),
  );
  return used ? "USED" : "READY";
}

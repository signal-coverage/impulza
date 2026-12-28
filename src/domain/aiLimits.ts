/**
 * Limits on what reaches the models and what they send back. None of them
 * depends on a model doing what it was told.
 */
const HOUR_MS = 60 * 60_000;
export const DAY_MS = 24 * HOUR_MS;

export interface RateLimit {
  ms: number;
  max: number;
}

/** Client messages a business may send before its chat goes to the owner. */
export const INBOUND_LIMITS: RateLimit[] = [
  { ms: HOUR_MS, max: 80 },
  { ms: DAY_MS, max: 200 },
];
/** Replies the agent may send to one business. */
export const REPLY_LIMITS: RateLimit[] = [
  { ms: HOUR_MS, max: 30 },
  { ms: DAY_MS, max: 80 },
];
/** Off-topic requests answered with a redirect, per day, before giving up. */
export const MAX_REDIRECTS_PER_DAY = 2;

/** Of one client message, what a model is shown. */
export const MAX_MESSAGE_CHARS = 2_000;
/** Of the unanswered messages, what the classifier is shown. */
export const MAX_CLASSIFY_CHARS = 6_000;
export const MAX_HISTORY_MESSAGES = 80;
export const MAX_HISTORY_CHARS = 24_000;
/** A longer answer is not a sales message, and is not sent. */
export const MAX_REPLY_CHARS = 1_500;

/** The only answer to an off-topic request: no model writes it. */
export const OFF_TOPIC_REDIRECT =
  "Con eso no te puedo ayudar: por acá solo me ocupo de la página web de tu negocio. Si querés, seguimos con eso. Zoe, de Impulza";

const CUT = "\n[...]\n";

/** Keeps the start and the end: what a client asks often comes last. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const tail = Math.floor(max / 4);
  return `${text.slice(0, max - tail - CUT.length)}${CUT}${text.slice(-tail)}`;
}

/** The newest messages that fit, oldest first. The last one always does. */
export function recentWithin<T extends { body: string }>(messages: T[]): T[] {
  let start = Math.max(0, messages.length - MAX_HISTORY_MESSAGES);
  let chars = messages
    .slice(start)
    .reduce((total, { body }) => total + body.length, 0);
  while (chars > MAX_HISTORY_CHARS && start < messages.length - 1) {
    chars -= messages[start].body.length;
    start += 1;
  }
  return messages.slice(start);
}

/** Whether there are more of them than any window allows. */
export function overLimit(
  times: Date[],
  now: Date,
  limits: RateLimit[],
): boolean {
  return limits.some(
    ({ ms, max }) =>
      times.filter((time) => now.getTime() - time.getTime() < ms).length > max,
  );
}

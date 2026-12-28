/**
 * The client's email for the payment. We ask once, with our own words, and read
 * the address from what the client writes next: no model decides what it is.
 */
import { plainWords } from "@/src/domain/optOut";
import type { Message } from "@/src/domain/types";

export const EMAIL_QUESTION =
  "¡Genial! Antes de pasarte el link de pago, ¿me compartís tu mail? Es para registrarlo en el pago con Mercado Pago. Si preferís no darlo, escribí «sin mail» y seguimos igual. Zoe, de Impulza";

const MAX_EMAIL = 254;
const MAX_LOCAL_PART = 64;
const EMAIL =
  /^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

export function isEmail(value: string): boolean {
  return (
    value.length <= MAX_EMAIL &&
    value.indexOf("@") <= MAX_LOCAL_PART &&
    EMAIL.test(value)
  );
}

/** The last address written in a text, if any. */
const emailIn = (text: string): string | null =>
  text
    .split(/[\s<>()[\],;:"'«»¿?¡!]+/)
    .map((word) => word.replace(/\.+$/, ""))
    .findLast(isEmail) ?? null;

// "No" and "no gracias" alone usually opt out.
const NO = new Set(["no", "no gracias"]);
const DECLINES = new Set([
  ...NO,
  "sin mail",
  "sin email",
  "sin correo",
  "no tengo",
  "no tengo mail",
  "prefiero no",
  "paso",
]);

export const declinesEmail = (body: string): boolean =>
  DECLINES.has(plainWords(body));

const spoken = (m: Message) => m.direction === "OUT" && m.status !== "FAILED";
// Its link to the preview may follow in the same message.
const asks = (m: Message) => spoken(m) && m.body.startsWith(EMAIL_QUESTION);

export const emailWasAsked = (messages: Message[]): boolean =>
  messages.some(asks);

/** Whether the question is the last thing we said, so it is being answered. */
export function awaitingEmail(messages: Message[]): boolean {
  const last = messages.findLast(spoken);
  return last !== undefined && asks(last);
}

/** What the client wrote since we asked, oldest first. */
function answers(messages: Message[]): Message[] {
  const asked = messages.findIndex(asks);
  return asked === -1
    ? []
    : messages.slice(asked + 1).filter((m) => m.direction === "IN");
}

/** The latest address the client gave after being asked. */
export function emailGiven(messages: Message[]): string | null {
  return (
    answers(messages)
      .map((m) => emailIn(m.body))
      .findLast((email) => email !== null) ?? null
  );
}

/**
 * Whether a bare "no" answers our question instead of opting out. Only the
 * first one does: repeating it opts out.
 */
export function answersNoToEmail(body: string, earlier: Message[]): boolean {
  return (
    NO.has(plainWords(body)) &&
    awaitingEmail(earlier) &&
    !answers(earlier).some((m) => declinesEmail(m.body))
  );
}

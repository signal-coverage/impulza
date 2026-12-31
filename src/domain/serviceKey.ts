/**
 * The keys a user types in Settings > Services, by the name of the variable
 * each one replaces. Everything else stays in the deployment, WhatsApp too,
 * since there is one number for everyone: see section 3 of
 * docs/multi-user-design.md.
 */
export const SERVICE_KEYS = [
  "GOOGLE_PLACES_API_KEY",
  "GOOGLE_PAGESPEED_API_KEY",
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "MERCADOPAGO_ACCESS_TOKEN",
  "MERCADOPAGO_WEBHOOK_SECRET",
  "MERCADOPAGO_PAYER_EMAIL",
  "RESEND_API_KEY",
  "OWNER_NOTIFICATION_EMAIL",
  "NOTIFICATION_FROM_EMAIL",
] as const;

export type ServiceKey = (typeof SERVICE_KEYS)[number];

/** Why a saved key is not in use. */
export type KeyProblem = "UNREADABLE" | "NO_MASTER_KEY";

/** What a value looks like, which also says how to type it. */
export type KeyFormat = "secret" | "email" | "sender";

export const MAX_KEY_LENGTH = 1000;

const FORMATS: Partial<Record<ServiceKey, KeyFormat>> = {
  MERCADOPAGO_PAYER_EMAIL: "email",
  OWNER_NOTIFICATION_EMAIL: "email",
  NOTIFICATION_FROM_EMAIL: "sender",
};

export const keyFormat = (name: ServiceKey): KeyFormat =>
  FORMATS[name] ?? "secret";

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

const RULES: Record<KeyFormat, { fits(value: string): boolean; say: string }> =
  {
    // Keys travel in HTTP headers, and an error there may repeat the header.
    secret: {
      fits: (value) => /^[\x21-\x7e]+$/.test(value),
      say: "A key has no spaces, line breaks or accented characters",
    },
    email: {
      fits: (value) => EMAIL.test(value),
      say: "Enter an email address",
    },
    sender: {
      fits: (value) => {
        const named = /^[^<>\r\n]*<([^<>]*)>$/.exec(value);
        return EMAIL.test(named ? named[1] : value);
      },
      say: "Enter an email address, or Name <address>",
    },
  };

/** Why this value cannot be saved, or null. It never repeats the value. */
export function keyProblem(name: ServiceKey, value: string): string | null {
  if (!value) return "Enter a value";
  if (value.length > MAX_KEY_LENGTH) {
    return `A value cannot be longer than ${MAX_KEY_LENGTH} characters`;
  }
  const rule = RULES[keyFormat(name)];
  return rule.fits(value) ? null : rule.say;
}

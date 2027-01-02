import type { Env } from "@/src/server/env";

/**
 * Who answers for the public site and how to reach them. All optional: the
 * pages read completely without any of it, and then the way to get in touch is
 * to reply to one of our WhatsApp messages.
 */
export interface PublicContact {
  legalName?: string;
  email?: string;
  address?: string;
  /** Digits only, country code first, as wa.me takes it. */
  whatsapp?: string;
}

/** Anything else, such as a local number, would open a chat with a stranger. */
function whatsappNumber(value = ""): string | undefined {
  const digits = value.replace(/\D/g, "");
  const written = /^\+?[\d\s()-]+$/.test(value);
  return written && digits.length >= 11 && digits.length <= 15
    ? digits
    : undefined;
}

export function publicContact(env: Env): PublicContact {
  return {
    legalName: env.publicLegalName,
    email: env.publicContactEmail,
    address: env.publicAddress,
    whatsapp: whatsappNumber(env.publicWhatsappNumber),
  };
}

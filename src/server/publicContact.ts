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
}

export function publicContact(env: Env): PublicContact {
  return {
    legalName: env.publicLegalName,
    email: env.publicContactEmail,
    address: env.publicAddress,
  };
}

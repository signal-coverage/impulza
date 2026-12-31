import type { ServiceKey } from "@/src/domain/serviceKey";

/** What each key is for, as the setup says it. */
export const KEY_HINTS: Record<ServiceKey, string> = {
  GOOGLE_PLACES_API_KEY: "Searches Google Maps for businesses.",
  GOOGLE_PAGESPEED_API_KEY: "Audits the sites businesses already have.",
  ANTHROPIC_API_KEY: "Lets Zoe write the replies.",
  OPENAI_API_KEY: "Lets Zoe write the replies.",
  GOOGLE_GENERATIVE_AI_API_KEY:
    "Lets Zoe write the replies. A Gemini key, not the Places one.",
  MERCADOPAGO_ACCESS_TOKEN: "Creates the payment links, paid to your account.",
  MERCADOPAGO_WEBHOOK_SECRET:
    "Proves that payment notices come from Mercado Pago.",
  MERCADOPAGO_PAYER_EMAIL:
    "For test payments only: it replaces the client's email.",
  RESEND_API_KEY: "Sends the email alerts.",
  OWNER_NOTIFICATION_EMAIL: "Where the alerts go.",
  NOTIFICATION_FROM_EMAIL:
    "Who the alerts come from. Its domain must be verified in Resend.",
};

/**
 * The keys a user has to save before the panel opens to them. Without one of
 * these the sale cannot go from the search to the payment. Email alerts and the
 * Mercado Pago payer email are extras: what needs them stays off. WhatsApp is
 * not theirs to set up.
 */
import { AI_PROVIDER_INFO, type AiProvider } from "@/src/domain/aiProvider";
import type { KeyProblem, ServiceKey } from "@/src/domain/serviceKey";

export const requiredKeys = (provider: AiProvider): ServiceKey[] => [
  "GOOGLE_PLACES_API_KEY",
  AI_PROVIDER_INFO[provider].key,
  "MERCADOPAGO_ACCESS_TOKEN",
  "MERCADOPAGO_WEBHOOK_SECRET",
];

/**
 * The required ones without a saved value the app can use: `saved` holds the
 * saved keys, each with what is wrong with it, or null.
 */
export const keysStillNeeded = (
  provider: AiProvider,
  saved: ReadonlyMap<ServiceKey, KeyProblem | null>,
): ServiceKey[] =>
  requiredKeys(provider).filter((name) => saved.get(name) !== null);

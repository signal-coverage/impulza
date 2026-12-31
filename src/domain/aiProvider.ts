/** Who can write Zoe's replies. Each user picks one and types its key. */
import type { ServiceKey } from "@/src/domain/serviceKey";

export const AI_PROVIDERS = ["anthropic", "openai", "google"] as const;

export type AiProvider = (typeof AI_PROVIDERS)[number];

export const DEFAULT_AI_PROVIDER: AiProvider = "anthropic";

export const AI_PROVIDER_INFO: Record<
  AiProvider,
  { label: string; key: ServiceKey }
> = {
  anthropic: { label: "Anthropic", key: "ANTHROPIC_API_KEY" },
  openai: { label: "OpenAI", key: "OPENAI_API_KEY" },
  google: { label: "Google Gemini", key: "GOOGLE_GENERATIVE_AI_API_KEY" },
};

/** The one chosen. A stored name this code does not know counts as none. */
export const aiProviderOf = (chosen: unknown): AiProvider =>
  AI_PROVIDERS.find((provider) => provider === chosen) ?? DEFAULT_AI_PROVIDER;

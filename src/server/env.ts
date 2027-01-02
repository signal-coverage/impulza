import {
  AI_PROVIDER_INFO,
  DEFAULT_AI_PROVIDER,
  type AiProvider,
} from "@/src/domain/aiProvider";
import {
  SERVICE_KEYS,
  type KeyProblem,
  type ServiceKey,
} from "@/src/domain/serviceKey";

const VARIABLES = {
  databaseUrl: "DATABASE_URL",
  googlePlacesApiKey: "GOOGLE_PLACES_API_KEY",
  googlePagespeedApiKey: "GOOGLE_PAGESPEED_API_KEY",
  clerkPublishableKey: "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  clerkSecretKey: "CLERK_SECRET_KEY",
  ownerClerkUserId: "OWNER_CLERK_USER_ID",
  anthropicApiKey: "ANTHROPIC_API_KEY",
  openaiApiKey: "OPENAI_API_KEY",
  googleGenerativeAiApiKey: "GOOGLE_GENERATIVE_AI_API_KEY",
  whatsappToken: "WHATSAPP_TOKEN",
  whatsappPhoneNumberId: "WHATSAPP_PHONE_NUMBER_ID",
  whatsappBusinessAccountId: "WHATSAPP_BUSINESS_ACCOUNT_ID",
  whatsappVerifyToken: "WHATSAPP_VERIFY_TOKEN",
  whatsappAppSecret: "WHATSAPP_APP_SECRET",
  whatsappTemplateName: "WHATSAPP_TEMPLATE_NAME",
  whatsappTemplateLanguage: "WHATSAPP_TEMPLATE_LANGUAGE",
  mercadoPagoAccessToken: "MERCADOPAGO_ACCESS_TOKEN",
  mercadoPagoWebhookSecret: "MERCADOPAGO_WEBHOOK_SECRET",
  mercadoPagoPayerEmail: "MERCADOPAGO_PAYER_EMAIL",
  blobReadWriteToken: "BLOB_READ_WRITE_TOKEN",
  inngestEventKey: "INNGEST_EVENT_KEY",
  inngestSigningKey: "INNGEST_SIGNING_KEY",
  /** Encrypts the keys typed in the app. */
  secretsMasterKey: "SECRETS_MASTER_KEY",
  appUrl: "APP_URL",
  resendApiKey: "RESEND_API_KEY",
  ownerNotificationEmail: "OWNER_NOTIFICATION_EMAIL",
  notificationFromEmail: "NOTIFICATION_FROM_EMAIL",
  publicLegalName: "PUBLIC_LEGAL_NAME",
  publicContactEmail: "PUBLIC_CONTACT_EMAIL",
  publicAddress: "PUBLIC_ADDRESS",
  /** The number clients dial, which the phone number id is not. */
  publicWhatsappNumber: "PUBLIC_WHATSAPP_NUMBER",
  /** Set by Vercel: "production", "preview" or "development". */
  vercelEnv: "VERCEL_ENV",
} as const;

export type EnvKey = keyof typeof VARIABLES;
export type Env = { production: boolean } & { [key in EnvKey]?: string };

const ENV_KEYS = Object.fromEntries(
  Object.entries(VARIABLES).map(([key, name]) => [name, key]),
) as Record<(typeof VARIABLES)[EnvKey], EnvKey>;

/** Where the value of a variable is kept in Env. */
export const envKey = (name: ServiceKey): EnvKey => ENV_KEYS[name];

/** The variable a value of Env comes from. */
export const variableName = (key: EnvKey): string => VARIABLES[key];

export function readEnv(
  source: Record<string, string | undefined> = process.env,
): Env {
  const env: Env = { production: source.NODE_ENV === "production" };
  for (const [key, name] of Object.entries(VARIABLES)) {
    const value = source[name]?.trim();
    if (value) env[key as EnvKey] = value;
  }
  return env;
}

export function clerkConfigured(env: Env): boolean {
  return Boolean(env.clerkPublishableKey && env.clerkSecretKey);
}

interface Service {
  name: string;
  /** What stops working without it. */
  purpose: string;
  /** What it lets the user do, which the setup groups the keys by. */
  enables: string;
  /** All of them make it configured. */
  needs: EnvKey[];
  /** Change what it does, without being needed. */
  optional?: EnvKey[];
  /** On the service the user picks an AI provider for. */
  provider?: AiProvider;
}

/**
 * What Settings > Services lists: what each user sets for themselves. What the
 * deployment sets for everyone is left out, like sign-in and the one WhatsApp
 * number, and so is the PageSpeed key: the Places one covers it, though one
 * already there is still used.
 */
const services = (provider: AiProvider): Service[] => [
  {
    name: "Google Places",
    enables: "Find businesses",
    purpose: "Finds businesses for the search queue.",
    needs: ["googlePlacesApiKey"],
  },
  {
    name: "Zoe's replies",
    enables: "Answer clients",
    purpose: "The AI that writes them. Only the chosen provider's key is used.",
    needs: [envKey(AI_PROVIDER_INFO[provider].key)],
    provider,
  },
  {
    name: "Mercado Pago",
    enables: "Take payments",
    purpose: "Takes the payments.",
    needs: ["mercadoPagoAccessToken", "mercadoPagoWebhookSecret"],
    optional: ["mercadoPagoPayerEmail"],
  },
  {
    name: "Email alerts (Resend)",
    enables: "Hear when a chat needs you",
    purpose: "Emails you when a chat needs you.",
    needs: ["resendApiKey", "ownerNotificationEmail"],
    optional: ["notificationFromEmail"],
  },
];

export function inngestConfigured(env: Env): boolean {
  return Boolean(env.inngestEventKey && env.inngestSigningKey);
}

const isServiceKey = (name: string): name is ServiceKey =>
  (SERVICE_KEYS as readonly string[]).includes(name);

export interface VariableStatus {
  name: string;
  /** Whether it has a value in use, from wherever it comes. */
  set: boolean;
  /** Present when the app can set it. */
  app?: { saved: boolean; problem?: KeyProblem };
}

/** Which services have credentials and which variables, never the values. */
export function configuredServices(
  env: Env,
  saved: ReadonlyMap<ServiceKey, KeyProblem | null> = new Map(),
  /** The one the user chose for Zoe's replies. */
  chosen: AiProvider = DEFAULT_AI_PROVIDER,
) {
  const variable = (key: EnvKey): VariableStatus => {
    const name = VARIABLES[key];
    const status = { name, set: Boolean(env[key]) };
    if (!isServiceKey(name)) return status;
    const problem = saved.get(name);
    return {
      ...status,
      app: { saved: saved.has(name), ...(problem && { problem }) },
    };
  };
  return services(chosen).map(
    ({ name, enables, purpose, provider, needs, optional = [] }) => ({
      name,
      enables,
      purpose,
      ...(provider && { provider }),
      configured: needs.every((key) => Boolean(env[key])),
      variables: needs.map(variable),
      optional: optional.map(variable),
    }),
  );
}

export type ServiceStatus = ReturnType<typeof configuredServices>[number];

const VARIABLES = {
  databaseUrl: "DATABASE_URL",
  googlePlacesApiKey: "GOOGLE_PLACES_API_KEY",
  googlePagespeedApiKey: "GOOGLE_PAGESPEED_API_KEY",
  clerkPublishableKey: "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  clerkSecretKey: "CLERK_SECRET_KEY",
  ownerClerkUserId: "OWNER_CLERK_USER_ID",
  anthropicApiKey: "ANTHROPIC_API_KEY",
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
  appUrl: "APP_URL",
  resendApiKey: "RESEND_API_KEY",
  ownerNotificationEmail: "OWNER_NOTIFICATION_EMAIL",
  notificationFromEmail: "NOTIFICATION_FROM_EMAIL",
  publicLegalName: "PUBLIC_LEGAL_NAME",
  publicContactEmail: "PUBLIC_CONTACT_EMAIL",
  publicAddress: "PUBLIC_ADDRESS",
  /** Set by Vercel: "production", "preview" or "development". */
  vercelEnv: "VERCEL_ENV",
} as const;

export type EnvKey = keyof typeof VARIABLES;
export type Env = { production: boolean } & { [key in EnvKey]?: string };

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
  /** All of them make it configured. */
  needs: EnvKey[];
  /** Change what it does, without being needed. */
  optional?: EnvKey[];
}

const SERVICES: Service[] = [
  {
    name: "PostgreSQL database",
    purpose: "Keeps businesses, chats and orders.",
    needs: ["databaseUrl"],
  },
  {
    name: "Google Places",
    purpose: "Finds businesses for the search queue.",
    needs: ["googlePlacesApiKey"],
  },
  {
    name: "Google PageSpeed",
    purpose: "Audits existing websites. Without it, the Places key is used.",
    needs: ["googlePagespeedApiKey"],
  },
  {
    name: "Clerk",
    purpose: "Signs you in to this panel.",
    needs: ["clerkPublishableKey", "clerkSecretKey", "ownerClerkUserId"],
  },
  {
    name: "Anthropic",
    purpose: "Writes Zoe's replies.",
    needs: ["anthropicApiKey"],
  },
  {
    name: "WhatsApp Cloud API",
    purpose: "Sends and receives the messages.",
    needs: [
      "whatsappToken",
      "whatsappPhoneNumberId",
      "whatsappVerifyToken",
      "whatsappAppSecret",
    ],
    optional: [
      "whatsappBusinessAccountId",
      "whatsappTemplateName",
      "whatsappTemplateLanguage",
    ],
  },
  {
    name: "Mercado Pago",
    purpose: "Takes the payments.",
    needs: ["mercadoPagoAccessToken", "mercadoPagoWebhookSecret"],
    optional: ["mercadoPagoPayerEmail"],
  },
  {
    name: "Vercel Blob",
    purpose: "Stores client photos and the site ZIPs.",
    needs: ["blobReadWriteToken"],
  },
  {
    name: "Inngest",
    purpose: "Runs the daily messages and the background jobs.",
    needs: ["inngestEventKey", "inngestSigningKey"],
  },
  {
    name: "App URL",
    purpose: "The public address used in the links sent to clients.",
    needs: ["appUrl"],
  },
  {
    name: "Email alerts (Resend)",
    purpose: "Emails you when a chat needs you.",
    needs: ["resendApiKey", "ownerNotificationEmail"],
    optional: ["notificationFromEmail"],
  },
];

export function inngestConfigured(env: Env): boolean {
  return Boolean(env.inngestEventKey && env.inngestSigningKey);
}

/** Which services have credentials and which variables, never the values. */
export function configuredServices(env: Env) {
  const variable = (key: EnvKey) => ({
    name: VARIABLES[key],
    set: Boolean(env[key]),
  });
  return SERVICES.map(({ name, purpose, needs, optional = [] }) => ({
    name,
    purpose,
    configured: needs.every((key) => Boolean(env[key])),
    variables: needs.map(variable),
    optional: optional.map(variable),
  }));
}

export type ServiceStatus = ReturnType<typeof configuredServices>[number];

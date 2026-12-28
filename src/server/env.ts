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

const SERVICES: Array<{ name: string; needs: EnvKey[] }> = [
  { name: "PostgreSQL database", needs: ["databaseUrl"] },
  { name: "Google Places", needs: ["googlePlacesApiKey"] },
  { name: "Google PageSpeed", needs: ["googlePagespeedApiKey"] },
  {
    name: "Clerk",
    needs: ["clerkPublishableKey", "clerkSecretKey", "ownerClerkUserId"],
  },
  { name: "Anthropic", needs: ["anthropicApiKey"] },
  {
    name: "WhatsApp Cloud API",
    needs: [
      "whatsappToken",
      "whatsappPhoneNumberId",
      "whatsappVerifyToken",
      "whatsappAppSecret",
    ],
  },
  {
    name: "Mercado Pago",
    needs: ["mercadoPagoAccessToken", "mercadoPagoWebhookSecret"],
  },
  { name: "Vercel Blob", needs: ["blobReadWriteToken"] },
  { name: "Inngest", needs: ["inngestEventKey", "inngestSigningKey"] },
  { name: "App URL", needs: ["appUrl"] },
  {
    name: "Email alerts (Resend)",
    needs: ["resendApiKey", "ownerNotificationEmail"],
  },
];

export function inngestConfigured(env: Env): boolean {
  return Boolean(env.inngestEventKey && env.inngestSigningKey);
}

/** Which services have credentials, never the values. */
export function configuredServices(
  env: Env,
): Array<{ name: string; configured: boolean }> {
  return SERVICES.map(({ name, needs }) => ({
    name,
    configured: needs.every((key) => Boolean(env[key])),
  }));
}

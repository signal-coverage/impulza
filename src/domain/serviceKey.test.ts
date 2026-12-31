import { describe, expect, it } from "vitest";
import { keyProblem, SERVICE_KEYS } from "@/src/domain/serviceKey";

describe("SERVICE_KEYS", () => {
  // Section 3 of the design: these stay in the deployment.
  it.each([
    "DATABASE_URL",
    "CLERK_SECRET_KEY",
    "OWNER_CLERK_USER_ID",
    "APP_URL",
    "BLOB_READ_WRITE_TOKEN",
    "INNGEST_EVENT_KEY",
    "INNGEST_SIGNING_KEY",
    "SECRETS_MASTER_KEY",
    "PUBLIC_LEGAL_NAME",
  ])("does not let the app set %s", (name) => {
    expect(SERVICE_KEYS).not.toContain(name);
  });
});

describe("keyProblem", () => {
  it.each([
    ["ANTHROPIC_API_KEY", "sk-ant-api03_abc.DEF-123"],
    ["MERCADOPAGO_ACCESS_TOKEN", "APP_USR-1234-abcd"],
    ["WHATSAPP_PHONE_NUMBER_ID", "123456789012345"],
    ["WHATSAPP_BUSINESS_ACCOUNT_ID", "555"],
    ["WHATSAPP_VERIFY_TOKEN", "a phrase I chose!"],
    ["OWNER_NOTIFICATION_EMAIL", "owner@example.com"],
    ["MERCADOPAGO_PAYER_EMAIL", "test_payer@testuser.com"],
    ["NOTIFICATION_FROM_EMAIL", "alerts@example.com"],
    ["NOTIFICATION_FROM_EMAIL", "Impulza <alerts@example.com>"],
  ] as const)("accepts %s as %j", (name, value) => {
    expect(keyProblem(name, value)).toBeNull();
  });

  it.each([
    ["ANTHROPIC_API_KEY", ""],
    ["ANTHROPIC_API_KEY", "x".repeat(1001)],
    // A line break would end up in an HTTP header, and in the error about it.
    ["WHATSAPP_TOKEN", "token\nsecret"],
    ["GOOGLE_PLACES_API_KEY", "two words"],
    ["RESEND_API_KEY", "clavé"],
    // These go into the URL of a request.
    ["WHATSAPP_PHONE_NUMBER_ID", "123/../456"],
    ["WHATSAPP_BUSINESS_ACCOUNT_ID", "abc"],
    ["OWNER_NOTIFICATION_EMAIL", "not-an-address"],
    ["NOTIFICATION_FROM_EMAIL", "Impulza <nobody>"],
    ["WHATSAPP_VERIFY_TOKEN", "a\tb"],
  ] as const)("refuses %s as %j without repeating it", (name, value) => {
    const problem = keyProblem(name, value);
    expect(problem).toBeTruthy();
    if (value) expect(problem).not.toContain(value);
  });
});

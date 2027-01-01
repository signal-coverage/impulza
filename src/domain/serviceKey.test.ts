import { describe, expect, it } from "vitest";
import {
  KEY_LABELS,
  keyLabel,
  keyProblem,
  SERVICE_KEYS,
} from "@/src/domain/serviceKey";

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
    // One number for everyone.
    "WHATSAPP_TOKEN",
    "WHATSAPP_PHONE_NUMBER_ID",
    "WHATSAPP_BUSINESS_ACCOUNT_ID",
    "WHATSAPP_VERIFY_TOKEN",
    "WHATSAPP_APP_SECRET",
  ])("does not let the app set %s", (name) => {
    expect(SERVICE_KEYS).not.toContain(name);
  });
});

describe("what a user reads for a key", () => {
  it("is a name of its own, never the variable's", () => {
    const labels = SERVICE_KEYS.map((name) => KEY_LABELS[name]);
    expect(new Set(labels).size).toBe(SERVICE_KEYS.length);
    for (const label of labels) {
      expect(label).not.toMatch(/\b[A-Z0-9]+(_[A-Z0-9]+)+\b/);
    }
    expect(keyLabel("ANTHROPIC_API_KEY")).toBe("Anthropic API key");
  });

  it("says no more of a variable that is not a key", () => {
    expect(keyLabel("DATABASE_URL")).toBe("Deployment setting");
  });
});

describe("keyProblem", () => {
  it.each([
    ["ANTHROPIC_API_KEY", "sk-ant-api03_abc.DEF-123"],
    ["MERCADOPAGO_ACCESS_TOKEN", "APP_USR-1234-abcd"],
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
    ["MERCADOPAGO_ACCESS_TOKEN", "token\nsecret"],
    ["GOOGLE_PLACES_API_KEY", "two words"],
    ["RESEND_API_KEY", "clavé"],
    ["OWNER_NOTIFICATION_EMAIL", "not-an-address"],
    ["NOTIFICATION_FROM_EMAIL", "Impulza <nobody>"],
  ] as const)("refuses %s as %j without repeating it", (name, value) => {
    const problem = keyProblem(name, value);
    expect(problem).toBeTruthy();
    if (value) expect(problem).not.toContain(value);
  });
});

import { describe, expect, it } from "vitest";
import { readEnv } from "@/src/server/env";
import { publicContact } from "@/src/server/publicContact";

describe("publicContact", () => {
  it("is empty while nothing is set", () => {
    expect(publicContact(readEnv({}))).toEqual({});
  });

  it("gives what the deployment declares", () => {
    const env = readEnv({
      PUBLIC_LEGAL_NAME: "Example Company",
      PUBLIC_CONTACT_EMAIL: "hello@example.com",
      PUBLIC_ADDRESS: "Example Street 123",
    });
    expect(publicContact(env)).toEqual({
      legalName: "Example Company",
      email: "hello@example.com",
      address: "Example Street 123",
    });
  });

  it.each([
    ["+54 9 381 361-9752", "5493813619752"],
    ["5493813619752", "5493813619752"],
  ])("gives the WhatsApp number %j as wa.me takes it", (value, whatsapp) => {
    const env = readEnv({ PUBLIC_WHATSAPP_NUMBER: value });
    expect(publicContact(env)).toEqual({ whatsapp });
  });

  it.each([
    "",
    "3813619752",
    "not a number",
    "+54 9 381 call me",
    "1".repeat(16),
  ])("has no WhatsApp number for %j", (value) => {
    const env = readEnv({ PUBLIC_WHATSAPP_NUMBER: value });
    expect(publicContact(env)).toEqual({});
  });

  it("treats blank values as unset and trims the rest", () => {
    const env = readEnv({
      PUBLIC_LEGAL_NAME: "   ",
      PUBLIC_CONTACT_EMAIL: " hello@example.com ",
      PUBLIC_ADDRESS: "",
    });
    expect(publicContact(env)).toEqual({ email: "hello@example.com" });
  });
});

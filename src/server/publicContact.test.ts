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

  it("treats blank values as unset and trims the rest", () => {
    const env = readEnv({
      PUBLIC_LEGAL_NAME: "   ",
      PUBLIC_CONTACT_EMAIL: " hello@example.com ",
      PUBLIC_ADDRESS: "",
    });
    expect(publicContact(env)).toEqual({ email: "hello@example.com" });
  });
});

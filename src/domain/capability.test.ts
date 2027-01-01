import { describe, expect, it } from "vitest";
import { missingMessage } from "@/src/domain/capability";

describe("missingMessage", () => {
  it("says what is off and what to add, where", () => {
    expect(missingMessage("search", ["GOOGLE_PLACES_API_KEY"])).toBe(
      "Searching businesses is off: add Google Places API key in Settings > Services.",
    );
  });

  it("lists more than one in a sentence", () => {
    expect(
      missingMessage("alerts", ["RESEND_API_KEY", "OWNER_NOTIFICATION_EMAIL"]),
    ).toBe(
      "Email alerts are off: add Resend API key and Alert email in Settings > Services.",
    );
    expect(
      missingMessage("alerts", [
        "RESEND_API_KEY",
        "OWNER_NOTIFICATION_EMAIL",
        "NOTIFICATION_FROM_EMAIL",
      ]),
    ).toContain("Resend API key, Alert email and Sender email");
  });

  // There is nowhere in the app to add these.
  describe("what only the deployment sets", () => {
    it("says that WhatsApp is not set up, and points nowhere", () => {
      expect(
        missingMessage("send", ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]),
      ).toBe(
        "Sending messages is off: WhatsApp is not set up in this deployment.",
      );
    });

    it("says that there is no database", () => {
      expect(missingMessage("send", ["DATABASE_URL"])).toBe(
        "Sending messages is off: the deployment has no database.",
      );
    });

    it("names no other variable", () => {
      expect(missingMessage("send", ["APP_URL"])).toBe(
        "Sending messages is off: the deployment is not set up for it.",
      );
    });

    // Typing that key would not turn it on.
    it("comes before a key that is missing too", () => {
      expect(
        missingMessage("send", ["WHATSAPP_TOKEN", "GOOGLE_PLACES_API_KEY"]),
      ).toBe(
        "Sending messages is off: WhatsApp is not set up in this deployment.",
      );
    });
  });

  it.each([
    ["reply", "Zoe does not answer"],
    ["payments", "Payment links are off"],
    ["templates", "Templates cannot be listed or edited"],
    ["alerts", "Email alerts are off"],
  ] as const)("says %s in its own words", (capability, off) => {
    expect(missingMessage(capability, ["RESEND_API_KEY"])).toContain(
      `${off}: add Resend API key`,
    );
  });
});

import { describe, expect, it } from "vitest";
import { missingMessage } from "@/src/domain/capability";

describe("missingMessage", () => {
  it("says what is off and what to add, where", () => {
    expect(missingMessage("search", ["GOOGLE_PLACES_API_KEY"])).toBe(
      "Searching businesses is off: add GOOGLE_PLACES_API_KEY in Settings > Services.",
    );
  });

  it("lists more than one in a sentence", () => {
    expect(
      missingMessage("alerts", ["RESEND_API_KEY", "OWNER_NOTIFICATION_EMAIL"]),
    ).toBe(
      "Email alerts are off: add RESEND_API_KEY and OWNER_NOTIFICATION_EMAIL in Settings > Services.",
    );
    expect(
      missingMessage("alerts", [
        "RESEND_API_KEY",
        "OWNER_NOTIFICATION_EMAIL",
        "NOTIFICATION_FROM_EMAIL",
      ]),
    ).toContain("RESEND_API_KEY, OWNER_NOTIFICATION_EMAIL and");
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

    it("names any other variable", () => {
      expect(missingMessage("send", ["DATABASE_URL"])).toBe(
        "Sending messages is off: the deployment has no DATABASE_URL.",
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
      `${off}: add RESEND_API_KEY`,
    );
  });
});

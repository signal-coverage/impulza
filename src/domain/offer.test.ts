import { describe, expect, it } from "vitest";
import { offerFor } from "@/src/domain/offer";

describe("offerFor", () => {
  it.each([
    null,
    undefined,
    "",
    "instagram.com/x",
    "https://www.facebook.com/x",
    "https://m.facebook.com/x",
    "wa.me/x",
    "https://api.whatsapp.com/send?phone=1",
    "linktr.ee/x",
  ])("offers a landing page for %j", (website) => {
    expect(offerFor(website)).toBe("LANDING");
  });

  it.each(["https://panaderia.com.ar", "http://www.notfacebook.com"])(
    "offers a redesign for %s",
    (website) => {
      expect(offerFor(website)).toBe("REDESIGN");
    },
  );
});

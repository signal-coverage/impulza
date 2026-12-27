import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyMetaSignature } from "@/src/adapters/whatsapp/signature";

const body = new TextEncoder().encode('{"entry":[]}');
const sign = (secret: string) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

describe("verifyMetaSignature", () => {
  it("accepts a body signed with the app secret", () => {
    expect(verifyMetaSignature(body, sign("app-secret"), "app-secret")).toBe(
      true,
    );
  });

  it.each([
    ["another secret", sign("other")],
    ["no header", null],
    ["no prefix", sign("app-secret").slice(7)],
    ["a short value", "sha256=abcd"],
    ["not hex", `sha256=${"z".repeat(64)}`],
  ])("rejects %s", (_, header) => {
    expect(verifyMetaSignature(body, header, "app-secret")).toBe(false);
  });

  it("rejects a changed body", () => {
    const changed = new TextEncoder().encode('{"entry":[1]}');
    expect(
      verifyMetaSignature(changed, sign("app-secret"), "app-secret"),
    ).toBe(false);
  });
});

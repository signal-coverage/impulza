import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createSecretBox,
  parseMasterKey,
} from "@/src/adapters/crypto/secretBox";

const newKey = () => parseMasterKey(randomBytes(32).toString("base64"))!;

describe("parseMasterKey", () => {
  it("takes 32 bytes written in base64", () => {
    const bytes = randomBytes(32);
    expect(parseMasterKey(bytes.toString("base64"))).toEqual(bytes);
  });

  it.each([
    "",
    "short",
    randomBytes(31).toString("base64"),
    randomBytes(33).toString("base64"),
    randomBytes(32).toString("hex"),
    `${randomBytes(32).toString("base64")}!`,
  ])("refuses %j", (value) => {
    expect(parseMasterKey(value)).toBeNull();
  });
});

describe("createSecretBox", () => {
  const box = createSecretBox(newKey());
  const sealed = box.seal("owner", "ANTHROPIC_API_KEY", "sk-secret-value");

  it("opens what it sealed, without keeping it readable", () => {
    expect(sealed).not.toContain("sk-secret-value");
    expect(sealed).not.toContain(
      Buffer.from("sk-secret-value").toString("base64"),
    );
    expect(box.open("owner", "ANTHROPIC_API_KEY", sealed)).toBe(
      "sk-secret-value",
    );
  });

  it("seals the same value differently every time", () => {
    expect(box.seal("owner", "ANTHROPIC_API_KEY", "sk-secret-value")).not.toBe(
      sealed,
    );
  });

  it.each([
    ["another user", "guest", "ANTHROPIC_API_KEY"],
    ["another name", "owner", "WHATSAPP_TOKEN"],
  ])("does not open a value moved to %s", (_, userId, name) => {
    expect(box.open(userId, name, sealed)).toBeNull();
  });

  it("does not open with another master key", () => {
    const other = createSecretBox(newKey());
    expect(other.open("owner", "ANTHROPIC_API_KEY", sealed)).toBeNull();
  });

  it.each(["", "plain text", "v1.a.b.c", "v2.a.b.c"])(
    "answers null to %j instead of failing",
    (value) => {
      expect(box.open("owner", "ANTHROPIC_API_KEY", value)).toBeNull();
    },
  );

  it("does not open a changed value, or a shortened tag", () => {
    const [version, iv, tag, data] = sealed.split(".");
    const bytes = Buffer.from(data, "base64");
    bytes[0] ^= 1;
    for (const changed of [
      [version, iv, tag, bytes.toString("base64")],
      [version, iv, Buffer.from(tag, "base64").subarray(0, 4), data],
    ]) {
      const value = changed
        .map((part) =>
          typeof part === "string" ? part : part.toString("base64"),
        )
        .join(".");
      expect(box.open("owner", "ANTHROPIC_API_KEY", value)).toBeNull();
    }
  });
});

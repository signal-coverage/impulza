import { describe, expect, it } from "vitest";
import { normalizeArPhone } from "@/src/domain/phone";

describe("normalizeArPhone", () => {
  it.each([
    ["011 15-2345-6789", "+5491123456789"],
    ["+54 9 11 2345 6789", "+5491123456789"],
    ["11 2345-6789", "+5491123456789"],
    ["0054 9 11 2345 6789", "+5491123456789"],
    ["0351 15-456-7890", "+5493514567890"],
    ["02966 15-42-3456", "+5492966423456"],
  ])("normalizes %s", (raw, expected) => {
    expect(normalizeArPhone(raw)).toBe(expected);
  });

  it.each(["123", "", "0800 333 4444", "+1 305 123 4567", "+598 99 123 456"])(
    "rejects %s",
    (raw) => {
      expect(normalizeArPhone(raw)).toBeNull();
    },
  );
});

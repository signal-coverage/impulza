import { describe, expect, it } from "vitest";
import { senderPhone } from "@/src/domain/sender";

describe("senderPhone", () => {
  it.each(["5491123456789", "541123456789"])(
    "gives %s the stored format",
    (waId) => expect(senderPhone(waId)).toBe("+5491123456789"),
  );

  it("keeps a foreign number recognizable", () => {
    expect(senderPhone("14155550100")).toBe("+14155550100");
  });
});

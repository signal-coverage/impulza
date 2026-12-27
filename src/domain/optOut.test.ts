import { describe, expect, it } from "vitest";
import { isOptOutText } from "@/src/domain/optOut";

describe("isOptOutText", () => {
  it.each([
    "No",
    "BAJA",
    "no gracias",
    "No, gracias!",
    "No me interesa.",
    "stop",
    "  dar de baja ",
  ])("treats %j as an opt-out", (text) => {
    expect(isOptOutText(text)).toBe(true);
  });

  it.each(["no tengo web", "¿cuánto sale?", "No sé, contame más", ""])(
    "does not treat %j as an opt-out",
    (text) => {
      expect(isOptOutText(text)).toBe(false);
    },
  );
});

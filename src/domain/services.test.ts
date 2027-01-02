import { describe, expect, it } from "vitest";
import { isOptOutText } from "@/src/domain/optOut";
import {
  ADDITIONAL_SERVICES,
  quoteReply,
  SERVICE_QUOTE_REPLY,
} from "@/src/domain/services";

describe("additional services", () => {
  it("names the six services quoted apart", () => {
    expect(ADDITIONAL_SERVICES).toEqual([
      "Tienda online",
      "Alojamiento",
      "Dominio propio",
      "Menú digital",
      "Código QR",
      "Cambios en tu página",
    ]);
  });

  it("answers in our words, with no price and no promise of time", () => {
    expect(SERVICE_QUOTE_REPLY).toMatch(/se cotiza aparte/i);
    expect(SERVICE_QUOTE_REPLY).toContain("Zoe, de Impulza");
    expect(SERVICE_QUOTE_REPLY).not.toMatch(/\$|ARS|\d|hoy|mañana|horas|días/i);
    expect(isOptOutText(SERVICE_QUOTE_REPLY)).toBe(false);
  });
});

describe("quoteReply", () => {
  it("is our own text until the owner writes another", () => {
    expect(quoteReply(null)).toBe(SERVICE_QUOTE_REPLY);
    expect(quoteReply("   ")).toBe(SERVICE_QUOTE_REPLY);
    expect(quoteReply("Lo vemos aparte.")).toBe("Lo vemos aparte.");
  });
});

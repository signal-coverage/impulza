import { describe, expect, it } from "vitest";
import {
  firstMessageParams,
  renderFirstMessage,
} from "@/src/domain/messages";

describe("renderFirstMessage", () => {
  it("fills the approved template", () => {
    expect(renderFirstMessage(["La Espiga"])).toBe(
      "¡Hola, La Espiga! 👋 Soy *Zoe*, la asistente virtual de *Impulza*.\n\nTe contactamos porque creemos que podemos ayudarte a mejorar tu presencia online y conseguir que más personas conozcan tu negocio.\n\nYa sea creando una landing page desde cero o mejorando tu página web actual, podemos preparar una propuesta visual para que veas cómo podría quedar, *sin compromiso*.\n\n¿Te gustaría que te mostremos una primera idea?",
    );
  });
});

describe("firstMessageParams", () => {
  it("passes only the business name, on one line", () => {
    expect(firstMessageParams({ name: "Panadería\nLa  Espiga" })).toEqual([
      "Panadería La Espiga",
    ]);
  });
});

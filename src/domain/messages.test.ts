import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEMPLATES,
  renderFirstMessage,
  renderTemplate,
  templateParams,
} from "@/src/domain/messages";

const FIRST =
  "¡Hola, La Espiga! 👋 Soy *Zoe*, la asistente virtual de *Impulza*.\n\nTe contactamos porque creemos que podemos ayudarte a mejorar tu presencia online y conseguir que más personas conozcan tu negocio.\n\nYa sea creando una landing page desde cero o mejorando tu página web actual, podemos preparar una propuesta visual para que veas cómo podría quedar, *sin compromiso*.\n\n¿Te gustaría que te mostremos una primera idea?";

describe("renderFirstMessage", () => {
  it("fills the approved template", () => {
    expect(renderFirstMessage(["La Espiga"])).toBe(FIRST);
  });
});

describe("default templates", () => {
  it.each([
    [
      "FIRST",
      "impulza_presentacion_zoe",
      FIRST,
    ],
    [
      "FOLLOW_UP",
      "impulza_seguimiento",
      "¡Hola, La Espiga! 👋 Soy *Zoe*, de *Impulza*.\n\nHace unos días te escribimos para contarte cómo podemos ayudarte a mejorar tu presencia online.\n\nSi te interesa, podemos prepararte una primera idea de tu página, *sin compromiso*.\n\n¿Querés que te la mostremos?",
    ],
    [
      "RESUME",
      "impulza_retomar_charla",
      "¡Hola, La Espiga! 👋 Soy *Zoe*, de *Impulza*.\n\nQuedamos a mitad de camino con la propuesta para tu página y quería saber si te sigue interesando.\n\n¿Querés que sigamos desde donde quedamos?",
    ],
  ] as const)("has the text approved for %s", (purpose, name, text) => {
    const template = DEFAULT_TEMPLATES[purpose];
    expect(template).toMatchObject({ name, language: "es_AR" });
    expect(renderTemplate(template.text, "La Espiga")).toBe(text);
  });
});

describe("renderTemplate", () => {
  it("puts the name wherever the parameter is, as it is", () => {
    expect(renderTemplate("{{1}}: hola {{ 1 }}", "$& Co")).toBe(
      "$& Co: hola $& Co",
    );
  });
});

describe("templateParams", () => {
  it("passes only the business name, on one line", () => {
    expect(templateParams({ name: "Panadería\nLa  Espiga" })).toEqual([
      "Panadería La Espiga",
    ]);
  });
});

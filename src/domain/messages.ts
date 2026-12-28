import type { TemplateChoice, TemplatePurpose } from "@/src/domain/types";

// WhatsApp rejects template parameters with line breaks or runs of spaces.
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

const paragraphs = (...lines: string[]) => lines.join("\n\n");

/** The templates used unless another is chosen, as Meta approves them. */
export const DEFAULT_TEMPLATES: Record<TemplatePurpose, TemplateChoice> = {
  FIRST: {
    name: "impulza_presentacion_zoe",
    language: "es_AR",
    text: paragraphs(
      "¡Hola, {{1}}! 👋 Soy *Zoe*, la asistente virtual de *Impulza*.",
      "Te contactamos porque creemos que podemos ayudarte a mejorar tu presencia online y conseguir que más personas conozcan tu negocio.",
      "Ya sea creando una landing page desde cero o mejorando tu página web actual, podemos preparar una propuesta visual para que veas cómo podría quedar, *sin compromiso*.",
      "¿Te gustaría que te mostremos una primera idea?",
    ),
  },
  FOLLOW_UP: {
    name: "impulza_seguimiento",
    language: "es_AR",
    text: paragraphs(
      "¡Hola, {{1}}! 👋 Soy *Zoe*, de *Impulza*.",
      "Hace unos días te escribimos para contarte cómo podemos ayudarte a mejorar tu presencia online.",
      "Si te interesa, podemos prepararte una primera idea de tu página, *sin compromiso*.",
      "¿Querés que te la mostremos?",
    ),
  },
  RESUME: {
    name: "impulza_retomar_charla",
    language: "es_AR",
    text: paragraphs(
      "¡Hola, {{1}}! 👋 Soy *Zoe*, de *Impulza*.",
      "Quedamos a mitad de camino con la propuesta para tu página y quería saber si te sigue interesando.",
      "¿Querés que sigamos desde donde quedamos?",
    ),
  },
};

/** A template as it reaches the client, with the name in its one parameter. */
export function renderTemplate(text: string, name: string): string {
  // A function, so a "$" in the name is not read as a pattern.
  return text.replace(/\{\{\s*1\s*\}\}/g, () => name);
}

export function renderFirstMessage([name]: [string]): string {
  return renderTemplate(DEFAULT_TEMPLATES.FIRST.text, name);
}

/** Parameter {{1}} of every template: the business name. */
export function templateParams({ name }: { name: string }): [string] {
  return [oneLine(name)];
}

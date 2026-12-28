// WhatsApp rejects template parameters with line breaks or runs of spaces.
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** The text Meta has to approve, as it reaches the client. */
export function renderFirstMessage([name]: [string]): string {
  return [
    `¡Hola, ${name}! 👋 Soy *Zoe*, la asistente virtual de *Impulza*.`,
    "Te contactamos porque creemos que podemos ayudarte a mejorar tu presencia online y conseguir que más personas conozcan tu negocio.",
    "Ya sea creando una landing page desde cero o mejorando tu página web actual, podemos preparar una propuesta visual para que veas cómo podría quedar, *sin compromiso*.",
    "¿Te gustaría que te mostremos una primera idea?",
  ].join("\n\n");
}

/** Parameter {{1}} of the approved first-message template. */
export function firstMessageParams({ name }: { name: string }): [string] {
  return [oneLine(name)];
}

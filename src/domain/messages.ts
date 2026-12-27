import type { Offer } from "@/src/domain/types";

const MAX_FINDINGS = 3;

// WhatsApp rejects template parameters with line breaks or runs of spaces.
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

function detailFor(offer: Offer, findings: string[]): string {
  if (offer === "LANDING") {
    return "Vimos que todavía no tiene un sitio web propio y podemos armarle una página web para que más clientes puedan encontrarle.";
  }
  const listed = findings
    .slice(0, MAX_FINDINGS)
    .map((finding) => oneLine(finding).replace(/\.+$/, ""))
    .filter(Boolean);
  if (listed.length === 0) {
    return "Podemos prepararle una nueva versión de su sitio web.";
  }
  return `Revisamos su sitio web y notamos estos puntos a mejorar: ${listed.join("; ")}.`;
}

/** The text Meta has to approve, as it reaches the client. */
export function renderFirstMessage([name, detail]: [string, string]): string {
  return `Hola, ${name}. Somos Que te vean y este es un mensaje publicitario. ${detail} Si le interesa, le preparamos una muestra sin compromiso. Para no recibir más mensajes, responda BAJA.`;
}

/** Parameters {{1}} and {{2}} of the approved first-message template. */
export function firstMessageParams(input: {
  name: string;
  offer: Offer;
  findings: string[];
}): [string, string] {
  return [oneLine(input.name), detailFor(input.offer, input.findings)];
}

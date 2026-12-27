// Only whole messages count, so "no tengo web" keeps the conversation open.
const OPT_OUT_PHRASES = new Set([
  "no",
  "no gracias",
  "no me interesa",
  "no me interesa gracias",
  "baja",
  "dar de baja",
  "dame de baja",
  "darme de baja",
  "quiero darme de baja",
  "stop",
  "no quiero recibir mas mensajes",
  "no quiero mas mensajes",
  "no me escriban mas",
  "no me manden mas mensajes",
]);

export function isOptOutText(text: string): boolean {
  const normalized = text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return OPT_OUT_PHRASES.has(normalized);
}

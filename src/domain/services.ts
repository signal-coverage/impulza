/** What we also sell, apart from the page: each one is quoted on request. */
export const ADDITIONAL_SERVICES = [
  "Tienda online",
  "Alojamiento",
  "Dominio propio",
  "Menú digital",
  "Código QR",
  "Cambios en tu página",
] as const;

export type AdditionalService = (typeof ADDITIONAL_SERVICES)[number];

/** Our own words before leaving the chat to the owner, who quotes it. */
export const SERVICE_QUOTE_REPLY =
  "¡Buenísimo! Eso se cotiza aparte, así que le paso tu consulta a una persona de Impulza para que te responda por este chat. Zoe, de Impulza";

export const MAX_QUOTE_MESSAGE = 600;

/** The owner's own message, or ours. */
export const quoteReply = (custom: string | null) =>
  custom?.trim() || SERVICE_QUOTE_REPLY;

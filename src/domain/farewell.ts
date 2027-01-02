/** The one message a client gets when they ask not to be written to. */
const OPENING = "¡Gracias por tu tiempo! No te vamos a escribir más.";

/** Without a website there is no link line. */
export function farewellMessage(website: string | undefined): string {
  const url = website?.replace(/\/+$/, "");
  return [
    `${OPENING} Podés volver a escribirnos cuando quieras.`,
    ...(url ? [`Para más información, entrá a ${url}`] : []),
    "Zoe, de Impulza",
  ].join("\n");
}

export const isFarewell = (body: string): boolean => body.startsWith(OPENING);

/**
 * A client asking us to delete their data. Matched without a model, so it is
 * seen whatever the chat's limits or state. It only calls the owner to read
 * the chat: nothing is deleted from a match.
 */
const VERB = String.raw`\b(?:borr(?!ador)|elimin|suprim|supres)\w*`;
const OBJECT = String.raw`\bmis? (?:datos|informacion|numero|telefono|conversacion)\b`;
// Either order, within one sentence.
const REQUEST = new RegExp(
  `${VERB}[^.!?\\n]{0,40}${OBJECT}|${OBJECT}[^.!?\\n]{0,40}${VERB}`,
);
// "Borrá mi número de la página" is an edit of the site.
const ABOUT_THE_SITE = /\b(?:de|en) (?:la|mi) (?:pagina|web|muestra)\b|\b(?:del|en el) sitio\b/;
const NEGATED = /\bno (?:me )?(?:borr|elimin)/;

const STOP = new RegExp(
  [
    String.raw`\bno me (?:escriba|manden|mandes|contacten|contactes)`,
    String.raw`\bno me escribas`,
    String.raw`\b(?:dar(?:me)?|dame|denme) de baja\b`,
    String.raw`\bno quiero (?:recibir )?mas mensajes\b`,
    String.raw`\bno quiero recibir mensajes\b`,
  ].join("|"),
);

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export function asksForDeletion(text: string): boolean {
  const said = plain(text);
  return REQUEST.test(said) && !ABOUT_THE_SITE.test(said) && !NEGATED.test(said);
}

/**
 * Words asking not to be written to, anywhere in the message. Only for one that
 * already asks for deletion: elsewhere the whole message has to say it.
 */
export function asksToStop(text: string): boolean {
  return STOP.test(plain(text));
}

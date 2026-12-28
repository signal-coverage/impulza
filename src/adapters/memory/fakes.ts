import { DEFAULT_TEMPLATES } from "@/src/domain/messages";
import type { SiteAuditor } from "@/src/ports/auditor";
import type { Clock } from "@/src/ports/clock";
import type { Messenger, SendResult } from "@/src/ports/messenger";
import type { PlacesClient, PlaceSummary } from "@/src/ports/places";
import type { MessageTemplate, TemplateCatalog } from "@/src/ports/templates";

export function fixedClock(now: Date): Clock {
  return { now: () => new Date(now) };
}

/** Serves `known` places and whatever `search` produced earlier. */
export function createFakePlaces(
  search: (category: string, zone: string) => PlaceSummary[] = () => [],
  known: PlaceSummary[] = [],
): PlacesClient {
  const byId = new Map(known.map((place) => [place.placeId, place]));
  return {
    async search(category, zone) {
      const results = search(category, zone);
      for (const place of results) byId.set(place.placeId, place);
      return results;
    },
    async details(placeId) {
      return byId.get(placeId) ?? null;
    },
  };
}

export type SentMessage =
  | { to: string; kind: "TEMPLATE"; template: string; params: [string] }
  | { to: string; kind: "TEXT"; body: string };

/** Records what would have been sent; `respond` decides the outcome. */
export function createFakeMessenger(
  respond: (message: SentMessage) => SendResult | Promise<SendResult> = () => ({
    ok: true,
    externalId: `fake-wamid-${crypto.randomUUID()}`,
  }),
): Messenger & { sent: SentMessage[] } {
  const sent: SentMessage[] = [];
  const send = async (message: SentMessage) => {
    sent.push(message);
    return respond(message);
  };
  return {
    sent,
    sendTemplate: (to, { name }, params) =>
      send({ to, kind: "TEMPLATE", template: name, params }),
    sendText: (to, body) => send({ to, kind: "TEXT", body }),
    async downloadMedia() {
      return { bytes: new Uint8Array([137, 80, 78, 71]), mime: "image/png" };
    },
  };
}

const approved = (name: string, text: string): MessageTemplate => ({
  name,
  language: "es_AR",
  status: "APPROVED",
  category: "MARKETING",
  text,
  problem: null,
});

/** The three templates in use, one more to choose and one still in review. */
export const FAKE_TEMPLATES: MessageTemplate[] = [
  ...Object.values(DEFAULT_TEMPLATES).map(({ name, text }) =>
    approved(name, text),
  ),
  approved("impulza_presentacion_corta", "¡Hola, {{1}}! Soy Zoe, de Impulza."),
  {
    ...approved("impulza_promo", "¡Hola, {{1}}! Tenemos una promo."),
    status: "PENDING",
  },
];

export function createFakeTemplates(
  templates: MessageTemplate[] = FAKE_TEMPLATES,
): TemplateCatalog {
  return {
    async list() {
      return structuredClone(templates);
    },
  };
}

export function createFakeAuditor(
  result: (url: string) => { score: number; findings: string[] } = () => ({
    score: 38,
    findings: [
      "La página carga lento en celulares",
      "La página no se adapta bien a la pantalla del celular",
    ],
  }),
): SiteAuditor {
  return {
    async audit(url) {
      return result(url);
    },
  };
}

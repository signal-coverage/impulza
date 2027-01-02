import { DEFAULT_TEMPLATES } from "@/src/domain/messages";
import type { TemplateContent } from "@/src/domain/template";
import type { SiteAuditor } from "@/src/ports/auditor";
import type { Clock } from "@/src/ports/clock";
import type { Messenger, SendResult } from "@/src/ports/messenger";
import type {
  PlacesClient,
  PlaceSummary,
  SearchArea,
  Zone,
} from "@/src/ports/places";
import {
  TemplateWriteError,
  type MessageTemplate,
  type TemplateCatalog,
} from "@/src/ports/templates";

export function fixedClock(now: Date): Clock {
  return { now: () => new Date(now) };
}

const fakeZone = (
  id: string,
  label: string,
  latitude: number,
  longitude: number,
): Zone => ({
  placeId: `demo-zone-${id}`,
  label,
  center: { latitude, longitude },
  viewport: {
    low: { latitude: latitude - 0.02, longitude: longitude - 0.02 },
    high: { latitude: latitude + 0.02, longitude: longitude + 0.02 },
  },
});

/** Approximate positions, with namesakes in different provinces. */
export const FAKE_ZONES: Zone[] = [
  fakeZone("palermo", "Palermo, CABA, Argentina", -34.58, -58.42),
  fakeZone("caballito", "Caballito, CABA, Argentina", -34.62, -58.44),
  fakeZone("belgrano", "Belgrano, CABA, Argentina", -34.56, -58.46),
  fakeZone("lanus", "Lanús, Buenos Aires, Argentina", -34.7, -58.39),
  fakeZone("sm-ba", "San Martín, Buenos Aires, Argentina", -34.58, -58.54),
  fakeZone("sm-mza", "San Martín, Mendoza, Argentina", -33.08, -68.47),
  fakeZone("sm-andes", "San Martín de los Andes, Neuquén", -40.16, -71.35),
];

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Serves `known` places and whatever `search` produced earlier. */
export function createFakePlaces(
  search: (
    category: string,
    zone: string,
    area?: SearchArea,
  ) => PlaceSummary[] = () => [],
  known: PlaceSummary[] = [],
  zones: Zone[] = FAKE_ZONES,
): PlacesClient {
  const byId = new Map(known.map((place) => [place.placeId, place]));
  return {
    async suggestZones(input) {
      return zones
        .filter((zone) => plain(zone.label).includes(plain(input)))
        .map(({ placeId, label }) => {
          const [name, ...rest] = label.split(", ");
          return { placeId, name, detail: rest.join(", ") };
        });
    },
    async zone(placeId) {
      return zones.find((zone) => zone.placeId === placeId) ?? null;
    },
    async search(category, zone, area) {
      const results = area
        ? search(category, zone, area)
        : search(category, zone);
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

const textOf = ({ header, body, footer }: TemplateContent) =>
  [header, body, footer].filter(Boolean).join("\n\n");

const approved = (name: string, text: string): MessageTemplate => ({
  id: `fake-template-${name}`,
  name,
  language: "es_AR",
  status: "APPROVED",
  category: "MARKETING",
  text,
  problem: null,
  content: { header: "", body: text, footer: "", example: "La Espiga" },
  buttons: [],
  editBlocker: null,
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

/** An account that lives in memory: what is saved shows in the list. */
export function createFakeTemplates(
  templates: MessageTemplate[] = FAKE_TEMPLATES,
): TemplateCatalog {
  const stored = structuredClone(templates);
  return {
    async list() {
      return structuredClone(stored);
    },

    async create({ name, language, category, ...content }) {
      if (stored.some((t) => t.name === name && t.language === language)) {
        throw new TemplateWriteError(
          "Meta refused the template. There is already one with this name and language.",
        );
      }
      stored.push({
        id: `fake-template-${name}-${language}`,
        name,
        language,
        category,
        status: "PENDING",
        text: textOf(content),
        problem: null,
        content,
        buttons: [],
        editBlocker: null,
      });
      return { status: "PENDING" };
    },

    async edit(id, { category, content, buttons }) {
      const template = stored.find((t) => t.id === id);
      if (!template) {
        throw new TemplateWriteError("Meta refused the template. Unknown id.");
      }
      Object.assign(template, {
        category: category ?? template.category,
        status: template.status === "REJECTED" ? "PENDING" : "APPROVED",
        text: textOf(content),
        problem: null,
        content,
        buttons,
      });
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

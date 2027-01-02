/** Sample data for demo mode. Every business here is invented. */
import type { MemoryData } from "@/src/adapters/memory/store";
import { offerFor } from "@/src/domain/offer";
import { startOfArgentinaDay } from "@/src/domain/schedule";
import type {
  BusinessState,
  Message,
  Order,
  OrderStatus,
} from "@/src/domain/types";
import type { PlaceSummary } from "@/src/ports/places";

const HOUR = 3_600_000;

interface Sample {
  name: string;
  state: BusinessState;
  category: string;
  zone: string;
  site?: string;
  /** Days since the first message; undefined when never contacted. */
  contacted?: number;
  handoff?: boolean;
  /** Messages after the first one: C = client, A = agent. */
  chat?: Array<["C" | "A", string]>;
  order?: { amountArs: number; status: OrderStatus };
}

const hello: Array<["C" | "A", string]> = [
  ["C", "Hola, me interesa. ¿De qué se trata?"],
  ["A", "¡Hola! Te preparo una muestra. ¿Qué servicios querés destacar?"],
];
const preview: Array<["C" | "A", string]> = [
  ...hello,
  ["C", "Atención al público y envíos en el barrio."],
  ["A", "Listo, te envié el enlace privado con la muestra."],
];

const SAMPLES: Sample[] = [
  {
    name: "Panadería La Espiga",
    state: "CONTACTED",
    category: "panadería",
    zone: "Palermo",
    contacted: 0,
  },
  {
    name: "Peluquería Nova",
    state: "CONTACTED",
    category: "peluquería",
    zone: "Caballito",
    site: "https://peluquerianova.example.com.ar",
    contacted: 1,
  },
  {
    name: "Gimnasio Fuerza Sur",
    state: "CONTACTED",
    category: "gimnasio",
    zone: "Lanús",
    contacted: 2,
  },
  {
    name: "Ferretería El Tornillo",
    state: "CONTACTED",
    category: "ferretería",
    zone: "Palermo",
    contacted: 4,
  },
  {
    name: "Veterinaria Patitas",
    state: "REPLIED",
    category: "veterinaria",
    zone: "Belgrano",
    contacted: 0,
    chat: hello,
  },
  {
    name: "Florería Jazmín",
    state: "REPLIED",
    category: "florería",
    zone: "Caballito",
    site: "http://floreriajazmin.example.com.ar",
    contacted: 1,
    handoff: true,
    chat: [["C", "¿Puedo hablar con una persona?"]],
  },
  {
    name: "Taller Ruta 9",
    state: "REPLIED",
    category: "taller mecánico",
    zone: "Lanús",
    contacted: 3,
    chat: hello,
  },
  {
    name: "Estudio Contable Ríos",
    state: "PREVIEW_SENT",
    category: "contador",
    zone: "Belgrano",
    site: "https://estudiorios.example.com.ar",
    contacted: 1,
    chat: preview,
  },
  {
    name: "Cafetería Molino",
    state: "PREVIEW_SENT",
    category: "cafetería",
    zone: "Palermo",
    contacted: 2,
    handoff: true,
    chat: [...preview, ["C", "¿Se puede pagar en dos veces?"]],
    order: { amountArs: 180_000, status: "PENDING" },
  },
  {
    name: "Óptica Mirador",
    state: "PREVIEW_SENT",
    category: "óptica",
    zone: "Caballito",
    contacted: 4,
    chat: preview,
  },
  {
    name: "Lavadero Burbuja",
    state: "PAID",
    category: "lavadero",
    zone: "Lanús",
    contacted: 3,
    chat: preview,
    order: { amountArs: 180_000, status: "PAID" },
  },
  {
    name: "Heladería Nieve Azul",
    state: "DELIVERED",
    category: "heladería",
    zone: "Palermo",
    contacted: 2,
    chat: preview,
    order: { amountArs: 150_000, status: "DELIVERED" },
  },
  {
    name: "Vivero Los Talas",
    state: "DELIVERED",
    category: "vivero",
    zone: "Belgrano",
    site: "https://viverolostalas.example.com.ar",
    contacted: 4,
    chat: preview,
    order: { amountArs: 240_000, status: "DELIVERED" },
  },
  { name: "Kiosco Don Lito", state: "NEW", category: "kiosco", zone: "Lanús" },
  {
    name: "Librería Papiro",
    state: "NEW",
    category: "librería",
    zone: "Belgrano",
    site: "https://papiro.example.com.ar",
  },
  {
    name: "Rotisería Sabores",
    state: "LOST",
    category: "rotisería",
    zone: "Caballito",
    contacted: 8,
  },
  {
    name: "Cerrajería Llave Maestra",
    state: "UNREACHABLE",
    category: "cerrajería",
    zone: "Palermo",
  },
  {
    name: "Mueblería Roble",
    state: "OPTED_OUT",
    category: "mueblería",
    zone: "Lanús",
    contacted: 3,
    chat: [["C", "BAJA"]],
  },
];

const FINDINGS = [
  "La página carga lento en celulares (puntaje de velocidad: 34 de 100)",
  "La página no se adapta bien a la pantalla del celular",
];

/** Reachable at /p/demo-preview, to see the template without credentials. */
function samplePreview(
  businesses: Required<MemoryData>["businesses"],
  now: Date,
): Required<MemoryData>["previews"][number] {
  const owner = businesses.find((b) => b.state === "PREVIEW_SENT")!;
  return {
    token: "demo-preview",
    businessId: owner.id,
    createdAt: now,
    expiresAt: new Date(now.getTime() + 15 * 24 * HOUR),
    data: {
      name: "Estudio Contable Ríos",
      tagline: "Tus números en orden, sin vueltas",
      description:
        "Acompañamos a comercios y profesionales de Belgrano con sus impuestos, sueldos y trámites.",
      services: [
        "Liquidación de impuestos",
        "Monotributo y autónomos",
        "Liquidación de sueldos",
        "Constitución de sociedades",
      ],
      hours: "Lunes a viernes de 9 a 18",
      address: "Av. de Muestra 1459, Belgrano",
      whatsapp: owner.phone!,
      photos: [],
      category: owner.category,
    },
  };
}

/** What each sample order sold, so its payment can be delivered. */
function orderPreviews(
  businesses: Required<MemoryData>["businesses"],
  orders: Order[],
  places: PlaceSummary[],
  now: Date,
): Required<MemoryData>["previews"] {
  return orders.map((order, index) => {
    const owner = businesses.find((b) => b.id === order.businessId)!;
    const place = places.find((p) => p.placeId === owner.placeId)!;
    return {
      token: `demo-order-preview-${index + 1}`,
      businessId: owner.id,
      createdAt: order.createdAt,
      expiresAt: new Date(now.getTime() + 15 * 24 * HOUR),
      data: {
        name: place.name,
        tagline: `Tu ${owner.category} en ${owner.zone}`,
        description: "",
        services: ["Atención personalizada"],
        hours: "Lunes a viernes de 9 a 18",
        address: place.address ?? "",
        whatsapp: owner.phone!,
        photos: [],
        category: owner.category,
      },
    };
  });
}

export function createDemo(now: Date): {
  data: MemoryData;
  places: PlaceSummary[];
} {
  const places: PlaceSummary[] = [];
  const businesses: Required<MemoryData>["businesses"] = [];
  const audits: Required<MemoryData>["audits"] = [];
  const messages: Message[] = [];
  const orders: Order[] = [];
  const optOuts: Required<MemoryData>["optOuts"] = [];
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR);
  const sinceMidnight =
    (now.getTime() - startOfArgentinaDay(now).getTime()) / HOUR;

  SAMPLES.forEach((sample, index) => {
    const id = `demo-biz-${index + 1}`;
    const placeId = `demo-place-${index + 1}`;
    const phone = `+54911555501${String(index + 1).padStart(2, "0")}`;
    const offer = offerFor(sample.site);
    // Today's contacts stay today even just after midnight: the cap counts them.
    const contactedHours =
      sample.contacted === undefined
        ? null
        : sample.contacted === 0
          ? Math.min(4, sinceMidnight)
          : sample.contacted * 24 + 4;
    const contactedAt = contactedHours === null ? null : ago(contactedHours);
    const createdAt = ago((contactedHours ?? 2) + 1);

    places.push({
      placeId,
      name: sample.name,
      phone,
      website: sample.site ?? null,
      address: `Av. de Muestra ${1200 + index * 37}, ${sample.zone}`,
    });
    businesses.push({
      id,
      placeId,
      state: sample.state,
      offer,
      category: sample.category,
      zone: sample.zone,
      phone,
      siteData: null,
      handoff: sample.handoff ?? false,
      contactedAt,
      createdAt,
    });
    if (offer === "REDESIGN") {
      audits.push({
        businessId: id,
        score: 34,
        findings: FINDINGS,
        createdAt,
      });
    }

    const addMessage = (
      message: Pick<Message, "direction" | "author" | "kind" | "body">,
      createdAt: Date,
    ) => {
      messages.push({
        ...message,
        id: `demo-msg-${messages.length + 1}`,
        businessId: id,
        externalId: `demo-wamid-${messages.length + 1}`,
        status: message.direction === "OUT" ? "SENT" : "HANDLED",
        createdAt,
      });
    };
    if (contactedAt && contactedHours !== null) {
      addMessage(
        {
          direction: "OUT",
          author: "SYSTEM",
          kind: "TEMPLATE",
          body: "Mensaje de presentación (plantilla)",
        },
        contactedAt,
      );
      const chat = sample.chat ?? [];
      // Half an hour apart, closer when that would reach into the future.
      const gap = Math.min(0.5, contactedHours / (chat.length + 1));
      chat.forEach(([who, body], turn) => {
        addMessage(
          {
            direction: who === "C" ? "IN" : "OUT",
            author: who === "C" ? "CLIENT" : "AGENT",
            kind: "TEXT",
            body,
          },
          ago(contactedHours - (turn + 1) * gap),
        );
      });
    }
    if (sample.order) {
      orders.push({
        ...sample.order,
        id: `demo-order-${index + 1}`,
        businessId: id,
        preferenceId: null,
        paymentId:
          sample.order.status === "PENDING" ? null : `demo-pay-${index + 1}`,
        paymentUrl: null,
        downloadToken: `demo-download-${index + 1}`,
        createdAt: contactedAt ?? createdAt,
      });
    }
    if (sample.state === "OPTED_OUT") {
      optOuts.push({ phone, createdAt: ago(1) });
    }
  });

  const targets = [
    { category: "panadería", zone: "Palermo" },
    { category: "peluquería", zone: "Caballito" },
    { category: "gimnasio", zone: "Lanús" },
  ].map((target, index) => ({
    ...target,
    id: `demo-target-${index + 1}`,
    active: true,
    lastRunAt: ago((3 - index) * 24),
    zonePlaceId: null,
    radiusKm: null,
  }));

  return {
    data: {
      businesses,
      audits,
      messages,
      orders,
      optOuts,
      targets,
      previews: [
        samplePreview(businesses, now),
        ...orderPreviews(businesses, orders, places, now),
      ],
      // Sample prices, so the sales flow can be walked to the end.
      settings: { priceLandingArs: 150_000, priceRedesignArs: 220_000 },
    },
    places,
  };
}

const SUFFIXES = [
  "del Centro",
  "La Esquina",
  "Don Pepe",
  "Los Andes",
  "El Puente",
  "San Martín",
];

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");

function hash(text: string): number {
  let value = 0;
  for (const char of text) {
    value = (value * 31 + char.codePointAt(0)!) % 10_000_000;
  }
  return value;
}

/** Stands in for a Places text search. */
export function demoSearch(category: string, zone: string): PlaceSummary[] {
  return SUFFIXES.map((suffix, index) => {
    const placeId = `demo-${slug(category)}-${slug(zone)}-${index + 1}`;
    const name = `${category.charAt(0).toUpperCase()}${category.slice(1)} ${suffix}`;
    const websites = [
      `https://${slug(name)}.example.com.ar`,
      `https://instagram.com/${slug(name)}`,
      null,
    ];
    return {
      placeId,
      name,
      phone: `11 6${String(hash(placeId)).padStart(7, "0")}`,
      website: websites[index % websites.length],
      address: `Calle de Muestra ${100 + index * 53}, ${zone}`,
    };
  });
}

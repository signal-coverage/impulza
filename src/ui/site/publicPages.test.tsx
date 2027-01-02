import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import PublicLayout, {
  metadata as layoutMetadata,
} from "@/app/(public)/layout";
import LandingPage, { metadata as landingMetadata } from "@/app/(public)/page";
import PrivacyPage, {
  metadata as privacyMetadata,
} from "@/app/(public)/privacy/page";
import { PREVIEW_DAYS } from "@/src/application/createPreview";
import { isOptOutText } from "@/src/domain/optOut";
import { OPT_OUT_EXAMPLES } from "@/src/ui/site/PrivacyPolicy";

// Next's compiler provides the fonts: there is none outside a build.
vi.mock("next/font/google", () => ({
  Bricolage_Grotesque: () => ({ variable: "display-font" }),
}));

// The public pages work with no Clerk keys and no database: importing either
// Clerk or the container from them fails this file.
vi.mock("@clerk/nextjs", () => {
  throw new Error("a public page imported Clerk");
});
vi.mock("@clerk/nextjs/server", () => {
  throw new Error("a public page imported Clerk");
});
vi.mock("@/src/server/container", () => {
  throw new Error("a public page imported the container");
});

const render = (page: React.ReactNode) =>
  renderToStaticMarkup(<PublicLayout>{page}</PublicLayout>);
const landing = () => render(<LandingPage />);
const privacy = () => render(<PrivacyPage />);
/** What a visitor reads, without the markup around it. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, " ");

const NO_CONTACT = {
  PUBLIC_WHATSAPP_NUMBER: "",
  PUBLIC_LEGAL_NAME: "",
  PUBLIC_CONTACT_EMAIL: "",
  PUBLIC_ADDRESS: "",
};
const CONTACT = {
  PUBLIC_LEGAL_NAME: "Example Company",
  PUBLIC_CONTACT_EMAIL: "hello@example.com",
  PUBLIC_ADDRESS: "Example Street 123",
};
const stub = (values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
};

afterEach(() => vi.unstubAllEnvs());

describe("the WhatsApp button", () => {
  const link = /href="https:\/\/wa\.me\/5493813619752\?text=Hola[^"]*"/;

  it("starts a chat with Zoe when the number is set", () => {
    stub({ ...NO_CONTACT, PUBLIC_WHATSAPP_NUMBER: "+54 9 381 361-9752" });
    const html = landing();
    expect(html).toMatch(link);
    // Floating: the logo alone, round and green, named for screen readers.
    const floating = html.match(
      /<a[^>]*aria-label="Escribile a Zoe por WhatsApp"[^>]*>(.*?)<\/a>/,
    );
    expect(floating?.[0]).toMatch(/fixed[^"]*size-18[^"]*rounded-full/);
    expect(floating?.[0]).toContain("bg-[#25d366]");
    expect(textOf(floating?.[1] ?? "x").trim()).toBe("");
    expect(textOf(html)).toContain("Empezamos por WhatsApp");
    expect(privacy()).toMatch(link);
  });

  it.each(["", "12"])("is not there for %j", (value) => {
    stub({ ...NO_CONTACT, PUBLIC_WHATSAPP_NUMBER: value });
    const html = landing();
    expect(html).not.toContain("wa.me");
    expect(textOf(html)).not.toContain("Escribile a Zoe");
  });

  it("is explained by the privacy policy", () => {
    const text = textOf(privacy()).replace(/\s+/g, " ");
    expect(text).toContain("Si nos escribís vos primero");
  });
});

describe.each([
  ["landing", landing],
  ["privacy policy", privacy],
])("the %s page", (_, page) => {
  it("leads to the privacy policy", () => {
    const html = page();
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/privacy#data-deletion"');
  });

  // Nobody is invited in from the public site.
  it("offers no way into the app", () => {
    const html = page();
    expect(html).not.toMatch(/href="\/(dashboard|sign-in|sign-up)/);
    expect(html).not.toContain("Acceso al panel");
  });

  it("reads completely without contact details", () => {
    stub(NO_CONTACT);
    const html = page();
    expect(html).toContain(
      "respondé cualquiera de nuestros mensajes de WhatsApp",
    );
    expect(html).not.toContain("mailto:");
    expect(html).not.toContain("<dt");
    expect(html).not.toContain("undefined");
  });

  it("names who is responsible and how to reach them when set", () => {
    stub(CONTACT);
    const html = page();
    expect(html).toContain("Example Company");
    expect(html).toContain("Example Street 123");
    expect(html).toContain('href="mailto:hello@example.com"');
  });
});

describe("public metadata", () => {
  it("goes by Impulza", () => {
    expect(layoutMetadata.openGraph?.siteName).toBe("Impulza");
    expect(landingMetadata.title).toMatch(/^Impulza/);
    expect(privacyMetadata.title).toMatch(/Impulza$/);
    expect(privacyMetadata.description).toContain("Impulza");
  });

  // The root layout hides everything from search engines by default.
  it("lets the public pages be indexed", () => {
    expect(layoutMetadata.robots).toEqual({ index: true, follow: true });
  });
});

describe("the privacy policy", () => {
  it("has a data deletion section reachable by its anchor", () => {
    expect(privacy()).toContain('id="data-deletion"');
  });

  // Deleting keeps the listing's id, so the search does not add it again.
  it("says everything that deleting keeps", () => {
    const [, section] = privacy().split('id="data-deletion"');
    const [deletion] = section.split('id="rights"');
    expect(deletion).toContain("lista de bajas");
    expect(deletion).toContain("identificador de la ficha de Google Maps");
    expect(deletion).toContain("contables o impositivas");
    // Orders whose link was sent stay, paid or not.
    expect(deletion).toContain("pedidos de pago");
    expect(deletion).toContain("copias de respaldo");
  });

  it("names Argentina's law and its control body", () => {
    const html = privacy();
    expect(html).toContain("25.326");
    expect(html).toContain("Agencia de Acceso a la Información Pública");
  });

  it("presents Zoe as a virtual assistant that is no person", () => {
    const text = textOf(privacy());
    expect(text).toContain("Zoe");
    expect(text).toContain("asistente virtual");
    expect(text).toContain("no es una persona");
  });

  // Whoever never answered is written to again, so the policy says so.
  it("says when we write again without being written to", () => {
    const [, section] = privacy().split('id="purposes"');
    const purposes = textOf(section.split('id="ai"')[0]);
    expect(purposes).toContain("un solo mensaje de seguimiento");
    expect(purposes).toContain("retomar la charla");
    expect(purposes).toContain("una sola vez hasta que vuelvas a escribirnos");
  });

  it("says when the assistant stops answering by itself", () => {
    const [, section] = privacy().split('id="ai"');
    const ai = textOf(section.split('id="providers"')[0]);
    expect(ai).toContain("temas que no tienen que ver");
    expect(ai).toContain("demasiados mensajes");
    expect(ai).toContain("pedís que borremos tus datos");
  });

  it("does not say that a failure silences the assistant", () => {
    const [, section] = privacy().split('id="ai"');
    const ai = textOf(section.split('id="providers"')[0]);
    expect(ai).not.toContain("algo falla.");
    expect(ai).toContain("Si algo falla");
  });

  it("says what an opt-out gets back, and what writing again does", () => {
    const [, section] = privacy().split('id="opt-out"');
    const optOut = textOf(section.split('id="data-deletion"')[0]);
    expect(optOut).toContain("un único mensaje de despedida");
    expect(optOut).toContain("Si más adelante nos escribís");
    expect(optOut).not.toContain("ni siquiera uno de confirmación");
  });

  it("says that Vercel runs the whole site, not only the files", () => {
    expect(textOf(privacy())).toMatch(/Aloja este sitio y el sistema/);
  });

  it("says that the download link does not expire", () => {
    expect(textOf(privacy())).toMatch(/enlace de descarga no vence/);
  });

  it("names the providers the code sends data to", () => {
    const html = privacy();
    for (const provider of [
      "Meta",
      "WhatsApp",
      "Anthropic",
      "OpenAI",
      "Google",
      "Mercado Pago",
      "Vercel",
      "Neon",
      "Inngest",
      "Resend",
    ]) {
      expect(html).toContain(provider);
    }
    // Clerk only holds the owner's own sign-in.
    expect(html).not.toContain("Clerk");
  });

  // The seller picks the AI, so the policy cannot promise only one.
  it("names every AI that may write the replies", () => {
    const ai = textOf(
      privacy().split('id="ai"')[1].split('id="providers"')[0],
    ).replace(/\s+/g, " ");
    for (const model of [
      "Claude, de Anthropic",
      "GPT, de OpenAI",
      "Gemini, de Google",
    ]) {
      expect(ai).toContain(model);
    }
  });

  it("says what happens with the email asked for before paying", () => {
    const html = privacy();
    const between = (from: string, to: string) =>
      textOf(html.split(`id="${from}"`)[1].split(`id="${to}"`)[0]).replace(
        /\s+/g,
        " ",
      );
    expect(between("data", "purposes")).toMatch(/correo electrónico.*opcional/);
    expect(between("providers", "transfers")).toMatch(
      /Mercado Pago\s*\..*tu correo electrónico, si nos lo diste/,
    );
    expect(between("data-deletion", "rights")).toMatch(/tu correo electrónico/);
    // The one case where a bare "no" is not an opt-out.
    expect(between("opt-out", "data-deletion")).toMatch(
      /si te preguntamos por tu mail.*no es una baja/i,
    );
  });

  it("only offers opt-out messages that really opt a number out", () => {
    const html = privacy();
    expect(OPT_OUT_EXAMPLES.length).toBeGreaterThan(0);
    for (const phrase of OPT_OUT_EXAMPLES) {
      expect(isOptOutText(phrase)).toBe(true);
      expect(html).toContain(phrase);
    }
  });

  it("gives the preview lifetime the product applies", () => {
    expect(privacy()).toContain(`${PREVIEW_DAYS} días`);
  });
});

describe("the landing page", () => {
  // A customer writing to the business, which is what the page's button does.
  it("shows an example chat between a customer and an invented business", () => {
    const [, figure] = landing().split(/<figure[^>]*>/);
    const sample = figure.split("</figure>")[0];
    const chats = sample.split(/data-trade="/).slice(1);
    expect(chats.length).toBe(4);
    for (const chat of chats) {
      expect(chat).toMatch(/aria-label="Conversación con [^"]+"/);
      expect(textOf(chat)).toContain("Cliente:");
      expect(textOf(chat)).toContain("Negocio:");
      // Nothing quotes a price.
      expect(textOf(chat)).not.toMatch(/\$|ARS|pesos/);
    }
    const text = textOf(sample);
    expect(text).toContain("Conversación de ejemplo");
    expect(text).toContain("negocio es inventado");
    expect(text).not.toContain("Zoe");
  });

  it("introduces Impulza and Zoe, its virtual assistant", () => {
    const text = textOf(landing());
    expect(text).toContain("Impulza");
    expect(text).toContain("Zoe");
    expect(text).toContain("asistente virtual");
  });

  it("states the company values", () => {
    const [, section] = landing().split('id="values"');
    const values = textOf(section);
    expect(values).toContain("En qué creemos");
    expect(values).toContain("Primero mirás, después decidís");
    expect(values).toContain("no se hace pasar por una persona");
    expect(values).toContain("Un no es un no");
  });

  it("walks through the five steps in order, all of them readable", () => {
    const [, list] = landing().split(/<ol[^>]*aria-label="Pasos"[^>]*>/);
    const steps = list.split("</ol>")[0];
    const titles = [...steps.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map(
      (match) => match[1],
    );
    expect(titles).toEqual([
      "Te escribimos por WhatsApp",
      "Le contás de tu negocio",
      "Mirás la propuesta",
      "Si te gusta, pagás",
      "Descargás tu sitio",
    ]);
  });

  // The menu reads in the order the page scrolls, in the header and the footer.
  it.each(["Principal", "Pie de página"])(
    "lists the sections of the %s menu in the order of the page",
    (menu) => {
      const html = landing();
      const nav = html.split(`aria-label="${menu}"`)[1].split("</nav>")[0];
      const ids = [...nav.matchAll(/href="\/#([^"]+)"/g)].map(
        (match) => match[1],
      );
      expect(ids.length).toBeGreaterThanOrEqual(3);
      const positions = ids.map((id) => html.indexOf(`id="${id}"`));
      expect(positions).not.toContain(-1);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    },
  );

  const imagesOf = (html: string) => html.match(/<img[^>]*>/g) ?? [];
  const described = (photo: string) => !/ alt=""/.test(photo);

  it("shows photos, each with its size and a description in English", () => {
    const photos = imagesOf(landing()).filter(described);
    expect(photos.length).toBeGreaterThanOrEqual(8);
    for (const photo of photos) {
      expect(photo).toMatch(/ alt="[A-Z][^"]{20,}"/);
      expect(photo).toContain(' lang="en"');
      expect(photo).toContain(" sizes=");
    }
  });

  // A moving strip's second list is the loop, not a second showing.
  it("shows no photo twice", () => {
    const html = landing().replace(
      /<ul[^>]*data-copy[^>]*>[\s\S]*?<\/ul>/g,
      "",
    );
    const sources = imagesOf(html).map(
      (photo) => photo.match(/ src="([^"]*)"/)?.[1],
    );
    expect(sources).not.toContain(undefined);
    const repeated = sources.filter((src, i) => sources.indexOf(src) !== i);
    expect(repeated).toEqual([]);
  });

  // Only the opening photo is on screen when the page arrives.
  it("loads the opening photo first and the rest as they are reached", () => {
    const [opening = "", ...rest] = imagesOf(landing());
    expect(opening.toLowerCase()).toContain('fetchpriority="high"');
    expect(opening).not.toContain('loading="lazy"');
    for (const photo of rest) expect(photo).toContain('loading="lazy"');
  });

  // The cards are all on the page, side by side, in the order they happen.
  it("numbers what is included, with no carousel", () => {
    const html = landing();
    const [, list] = html.split(
      /<ol[^>]*aria-label="Qué incluye tu página"[^>]*>/,
    );
    const cards = list.split(/<li[^>]*data-step/).slice(1);
    expect(
      cards.map((card) => card.match(/data-number[^>]*>(\d+)</)?.[1]),
    ).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(html).not.toMatch(/Ver las (anteriores|siguientes)/);
  });

  it("offers the extras as additional services, quoted apart", () => {
    const html = landing();
    const text = textOf(html).replace(/\s+/g, " ");
    expect(text).toContain("Servicios adicionales");
    expect(text).toContain("Se cotizan aparte");
    for (const service of [
      "Tienda online",
      "Alojamiento",
      "Dominio propio",
      "Menú digital",
      "Código QR",
      "Cambios en tu página",
    ]) {
      expect(html).toMatch(new RegExp(`<h3[^>]*>${service}</h3>`));
    }
    expect(text).not.toMatch(/no (está )?inclu(ye|id)/i);
  });

  // The photos beside it are off to the side, where the browser will not
  // fetch them by itself before they slide in.
  it("fetches the photo strip ahead, at the size of its tiles", () => {
    const html = landing();
    const [before, strip] = html.split(/<ul[^>]*aria-label="Fotos"[^>]*>/);
    expect(before.slice(before.lastIndexOf("data-load-ahead"))).toContain(
      'class="marquee-track"',
    );
    for (const photo of imagesOf(strip.split("</ul>")[0])) {
      expect(photo).toContain('sizes="min(70vw, 19rem)"');
    }
  });

  it("keeps the photo strip moving and offers no pause button", () => {
    const html = landing();
    expect(html).not.toContain("pause-motion");
    expect(textOf(html)).not.toContain("Pausar");
    const marquees = [...html.matchAll(/<div[^>]*class="(marquee[ "][^"]*)"/g)];
    const pausing = marquees.map((match) =>
      match[1].includes("marquee-pauses"),
    );
    // The words pause under the pointer, the photos do not.
    expect(pausing).toEqual([true, false]);
  });

  // A strip that goes round needs a second copy, which is not read out again.
  it("repeats moving strips for the eye only", () => {
    const html = landing();
    const copies = html.match(/<ul[^>]*data-copy[^>]*>[\s\S]*?<\/ul>/g) ?? [];
    expect(copies.length).toBeGreaterThanOrEqual(2);
    for (const copy of copies) {
      expect(copy.split(">")[0]).toContain("aria-hidden");
    }
    const outside = copies.reduce((rest, copy) => rest.replace(copy, ""), html);
    expect(imagesOf(outside).every(described)).toBe(true);
  });

  // Motion hides things only once a script is there to show them.
  it("sends everything visible, for readers without scripts", () => {
    expect(landing()).not.toContain("data-reveal-state");
  });

  it("says what is included, what is not, and how to stop the messages", () => {
    // A headline is one span per line: read the spacing as a visitor would.
    const text = textOf(landing()).replace(/\s+/g, " ");
    for (const words of [
      "Los archivos son tuyos",
      "Servicios adicionales",
      "¿Te llegó un mensaje nuestro?",
      "BAJA",
      "Qué hacemos con tus datos",
      "Pedir que los borremos",
      "Ejemplo de conversación",
    ]) {
      expect(text).toContain(words);
    }
  });

  it("credits the photos to Freepik, on the page that shows them", () => {
    const html = landing();
    expect(html).toMatch(
      /<a[^>]*href="https:\/\/www\.freepik\.com"[^>]*>Imágenes de Freepik<\/a>/,
    );
    expect(privacy()).not.toContain("freepik");
  });

  // There are no clients yet: nothing may suggest otherwise.
  it("claims no clients, figures, guarantees or prices", () => {
    const text = textOf(landing());
    expect(text).not.toMatch(/%|testimonio|garantiz|garantía/i);
    expect(text).not.toMatch(/\$\s?\d|ARS/);
    expect(text).not.toMatch(/nuestros clientes/i);
  });
});

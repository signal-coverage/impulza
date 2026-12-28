import { describe, expect, it } from "vitest";
import { DESIGN_IDS } from "@/src/domain/design";
import type { SiteData } from "@/src/domain/types";
import { renderSite } from "@/src/render/renderSite";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC";

const full: SiteData = {
  name: "Vivero Las Acacias",
  tagline: "Plantas para tu casa",
  description: "Te asesoramos para elegir lo que va en tu patio.",
  services: ["Plantas de interior", "Macetas", "Diseño de patios"],
  hours: "Martes a domingo de diez a dieciocho",
  address: "Calle de Muestra, Belgrano",
  whatsapp: "11 2345-6789",
  photos: [PNG, "https://example.com/dos.jpg"],
  category: "vivero",
};

/** The only words a design may add to what the business told us. */
const OWN_WORDS = [
  "Propuesta de Impulza: esta es una muestra sin compromiso, todavía no es el sitio publicado.",
  "Escribinos por WhatsApp",
  "Quiénes somos",
  "Servicios",
  "Fotos",
  "Dónde y cuándo",
  "Horarios",
  "Dirección",
];

const render = async (data: SiteData, proposalBanner = false) => {
  const files = await renderSite(data, { proposalBanner });
  const content = (path: string) =>
    String(files.find((file) => file.path === path)?.content);
  return {
    files,
    html: content("index.html"),
    css: content("styles.css"),
  };
};

describe.each(DESIGN_IDS)("the %s design", (design) => {
  it("shows everything the business gave", async () => {
    const { html } = await render({ ...full, design });
    for (const value of [
      full.name,
      full.tagline,
      full.description,
      full.hours,
      full.address,
      ...full.services,
    ]) {
      expect(html).toContain(value);
    }
    expect(html).toContain("https://wa.me/5491123456789");
    expect(html).toContain('src="images/photo-1.png"');
    expect(
      html.match(/<img [^>]*alt="Vivero Las Acacias, foto \d"/g),
    ).toHaveLength(2);
    expect(html).toContain('<html lang="es">');
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("writes nothing the business did not say", async () => {
    const { html, css } = await render({ ...full, design }, true);
    let visible = html
      .split("<body>")[1]
      .replace(/<!-- -->/g, "")
      .replace(/<[^>]+>/g, " ");
    for (const known of [
      ...OWN_WORDS,
      ...full.services,
      full.name,
      full.tagline,
      full.description,
      full.hours,
      full.address,
    ]) {
      visible = visible.split(known).join(" ");
    }
    expect(visible.replace(/\s+/g, "")).toBe("");
    // Nor through the stylesheet: generated content holds no words.
    for (const [, value] of css.matchAll(/(?<![\w-])content:([^;}]*)/g)) {
      expect(value.replace(/counter\([^)]*\)/g, "")).not.toMatch(
        /[\p{L}\p{N}]/u,
      );
    }
  });

  it("is a standalone page that works under the preview's security policy", async () => {
    const { html, css } = await render({ ...full, design });
    expect(html).not.toMatch(/<script|<style| style="|<form/i);
    expect(css).not.toMatch(/url\(|@import|@font-face/i);
    expect(css).toContain("@media");
  });

  it("leaves out the sections it has nothing for", async () => {
    const { html } = await render({
      ...full,
      design,
      tagline: "",
      description: "",
      services: [" "],
      hours: "",
      address: "",
      photos: [],
      whatsapp: "",
    });
    expect(html).not.toContain("<h2");
    expect(html).not.toContain("wa.me");
    expect(html).not.toContain("banner");
  });

  it("warns that a preview is not the published site", async () => {
    const { html } = await render({ ...full, design }, true);
    expect(html).toContain('class="banner"');
  });
});

describe("the choice of design", () => {
  it("gives each design its own stylesheet and page", async () => {
    const pages = await Promise.all(
      DESIGN_IDS.map((design) => render({ ...full, design })),
    );
    expect(new Set(pages.map((page) => page.css)).size).toBe(DESIGN_IDS.length);
    expect(new Set(pages.map((page) => page.html)).size).toBe(
      DESIGN_IDS.length,
    );
  });

  it("is the classic one for data made before there was a choice", async () => {
    const classic = await render({ ...full, design: "CLASSIC" });
    expect((await render(full)).files).toEqual(classic.files);
    expect((await render({ ...full, design: "GONE" as never })).files).toEqual(
      classic.files,
    );
  });
});

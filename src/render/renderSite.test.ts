import { describe, expect, it } from "vitest";
import type { SiteData } from "@/src/domain/types";
import { renderSite } from "@/src/render/renderSite";

const site = (overrides: Partial<SiteData> = {}): SiteData => ({
  name: "La Espiga",
  tagline: "Pan de todos los días",
  description: "Panadería de barrio desde 1998.",
  services: ["Pan artesanal", "Facturas"],
  hours: "Lunes a sábado de 7 a 20",
  address: "Av. de Muestra 1234, Palermo",
  whatsapp: "11 2345-6789",
  photos: [],
  category: "panadería",
  ...overrides,
});

type Files = Awaited<ReturnType<typeof renderSite>>;

const read = (files: Files, path: string) =>
  String(files.find((file) => file.path === path)?.content);
const html = async (data: SiteData, opts?: Parameters<typeof renderSite>[1]) =>
  read(await renderSite(data, opts), "index.html");

// A 1x1 PNG.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC";

describe("renderSite", () => {
  it("renders index.html and styles.css", async () => {
    const files = await renderSite(site());
    expect(files.map((file) => file.path)).toEqual([
      "index.html",
      "styles.css",
    ]);
    const page = read(files, "index.html");
    expect(page).toMatch(/^<!DOCTYPE html><html /i);
    expect(page.match(/<!DOCTYPE/gi)).toHaveLength(1);
    expect(page).toContain('<html lang="es">');
    expect(page).toContain('href="styles.css"');
    expect(read(files, "styles.css")).toContain("@media");
  });

  it("shows the business data", async () => {
    const page = await html(site());
    for (const text of [
      "La Espiga",
      "Pan de todos los días",
      "Panadería de barrio desde 1998.",
      "Pan artesanal",
      "Facturas",
      "Lunes a sábado de 7 a 20",
      "Av. de Muestra 1234, Palermo",
    ]) {
      expect(page).toContain(text);
    }
  });

  it("contacts through a WhatsApp button, never a form", async () => {
    const page = await html(site());
    expect(page).toContain('href="https://wa.me/5491123456789"');
    expect(page).toContain("Escribinos por WhatsApp");
    expect(page).not.toContain("<form");
  });

  it("has no button without a usable number", async () => {
    expect(await html(site({ whatsapp: "" }))).not.toContain("wa.me");
    expect(await html(site({ whatsapp: "123" }))).not.toContain("wa.me");
  });

  it("leaves out sections with no content", async () => {
    const page = await html(
      site({ services: [" "], hours: "", address: "", description: "" }),
    );
    for (const heading of ["Servicios", "Horarios", "Dirección"]) {
      expect(page).not.toContain(heading);
    }
  });

  it("escapes markup typed by the client", async () => {
    const attack = '<script>alert("x")</script>';
    const page = await html(
      site({
        name: attack,
        tagline: attack,
        description: attack,
        services: [attack],
        hours: attack,
        address: attack,
      }),
    );
    expect(page).not.toContain("<script");
    expect(page).toContain("&lt;script&gt;");
  });

  it("drops photo URLs that are not web images", async () => {
    const page = await html(
      site({
        photos: [
          "javascript:alert(1)",
          "  JavaScript:alert(2)",
          "data:text/html;base64,PHNjcmlwdD4=",
          "data:image/svg+xml;base64,PHN2Zz4=",
          "photo.jpg",
          "https://files.example.com/ok.jpg",
        ],
      }),
    );
    expect(page.toLowerCase()).not.toContain("javascript:");
    expect(page).not.toContain("data:");
    expect(page).not.toContain("photo.jpg");
    expect(page.match(/<img /g)).toHaveLength(1);
    expect(page).toContain('src="https://files.example.com/ok.jpg"');
  });

  it("writes embedded photos as image files", async () => {
    const files = await renderSite(site({ photos: [PNG] }));
    const image = files.find((file) => file.path === "images/photo-1.png");
    expect(image?.content).toBeInstanceOf(Uint8Array);
    expect([...(image!.content as Uint8Array).slice(1, 4)]).toEqual([
      80, 78, 71,
    ]);
    expect(read(files, "index.html")).toContain('src="images/photo-1.png"');
  });

  it("can keep embedded photos inside the page", async () => {
    const files = await renderSite(site({ photos: [PNG] }), {
      inlineImages: true,
    });
    expect(files.map((file) => file.path)).toEqual([
      "index.html",
      "styles.css",
    ]);
    expect(read(files, "index.html")).toContain(`src="${PNG}"`);
  });

  it("marks the page as a proposal only when asked", async () => {
    const banner = "Propuesta de Que te vean";
    expect(await html(site(), { proposalBanner: true })).toContain(banner);
    expect(await html(site())).not.toContain(banner);
    expect(await html(site())).not.toContain("Que te vean");
  });

  it("can point at assets served under another path", async () => {
    const page = await html(site({ photos: [PNG] }), { assetBase: "/p/abc/" });
    expect(page).toContain('href="/p/abc/styles.css"');
    expect(page).toContain('src="/p/abc/images/photo-1.png"');
  });

  it("gives each category its own accent color", async () => {
    const css = async (category: string) =>
      read(await renderSite(site({ category })), "styles.css");
    const accent = async (category: string) =>
      /--accent: (#[0-9a-f]{6});/.exec(await css(category))?.[1];
    const bakery = await accent("panadería");
    expect(bakery).toBeTruthy();
    expect(bakery).not.toBe(await accent("veterinaria"));
    expect(await accent("Panaderia artesanal")).toBe(bakery);
    expect(await css("x} body { display: none")).not.toContain("display: none");
  });
});

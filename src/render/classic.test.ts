import { describe, expect, it } from "vitest";
import { renderSite } from "@/src/render/renderSite";

// Links already sent are rendered again on every visit, and delivered sites are
// built from them: this design must not change. A new look is a new design.
const DATA = {
  name: "Panadería La Espiga",
  tagline: "Pan fresco todos los días",
  description: "Horneamos en el barrio.",
  services: ["Pan de campo", "Facturas"],
  hours: "Lunes a sábados de 7 a 20",
  address: "Calle de Muestra 123",
  whatsapp: "+5491123456789",
  photos: ["https://example.com/pan.jpg"],
  category: "panadería",
};

describe("the classic design", () => {
  it("renders what it always rendered", async () => {
    const files = await renderSite(DATA, { proposalBanner: true });
    expect(files).toMatchSnapshot();
  });
});

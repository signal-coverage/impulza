import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteDesign } from "@/src/ui/business/SiteDesign";

type Design = Parameters<typeof SiteDesign>[0]["design"];

const render = (design: Design) =>
  renderToStaticMarkup(
    createElement(SiteDesign, {
      design,
      saving: false,
      onChoose: () => {},
    }),
  );
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("SiteDesign", () => {
  it("offers the automatic pick, by name, and every design", () => {
    const html = render({ chosen: null, automatic: "EDITORIAL", sent: null });
    expect(text(html)).toContain(
      "Automatic (Editorial) Classic Editorial Bold",
    );
    expect(html).toContain('data-slot="select-trigger"');
    expect(html).toMatch(/<option value="AUTOMATIC" selected="">/);
    expect(text(html)).not.toContain("Latest link");
  });

  it("shows the choice and what the client already has", () => {
    const html = render({
      chosen: "BOLD",
      automatic: "CLASSIC",
      sent: "CLASSIC",
    });
    expect(html).toMatch(/<option value="BOLD" selected="">/);
    expect(text(html)).toContain("Latest link: Classic.");
    expect(text(html)).toContain(
      "A change applies to the next preview. Links already sent keep their design.",
    );
  });
});

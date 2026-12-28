import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SalesFunnel } from "@/src/ui/pipeline/SalesFunnel";

const render = (reversed: number) =>
  renderToStaticMarkup(
    createElement(SalesFunnel, {
      funnel: {
        steps: [
          { id: "contacted", count: 40, fromPrevious: null },
          { id: "replied", count: 10, fromPrevious: 0.25 },
          { id: "previewSent", count: 0, fromPrevious: 0 },
          { id: "sold", count: 0, fromPrevious: null },
        ],
        reversed,
      },
    }),
  );
const text = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("the sales funnel on the dashboard", () => {
  it("says every step, count and conversion in words, in order", () => {
    const html = render(0);
    expect(html).toContain("<ol");
    expect(text(html)).toMatch(
      /Contacted 40 .*Replied 10 25% of contacted .*Preview sent 0 0% of replied .*Sold 0 No preview sent yet/,
    );
  });

  it("hides the bars from screen readers: they repeat the numbers", () => {
    expect(render(0).match(/aria-hidden="true"/g)).toHaveLength(4);
  });

  it("says what was left out", () => {
    expect(text(render(0))).toContain("Test messages are left out.");
    expect(text(render(0))).not.toContain("refunded");
    expect(text(render(2))).toContain(
      "2 sales refunded or charged back are not counted as sold.",
    );
    expect(text(render(1))).toContain(
      "1 sale refunded or charged back is not counted as sold.",
    );
  });
});

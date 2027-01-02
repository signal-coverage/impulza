import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SidebarShell } from "@/src/ui/Sidebar";

/** Every link of the sidebar, with what it says about the current page. */
function links(path: string) {
  const html = renderToStaticMarkup(<SidebarShell path={path} />);
  return [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)].map(
    ([, attributes, content]) => ({
      href: attributes.match(/href="([^"]*)"/)?.[1],
      text: content
        .replace(/<[^>]+>/g, "")
        .replaceAll("&amp;", "&")
        .trim(),
      current: attributes.includes('aria-current="page"'),
      active: attributes.includes('data-active="true"'),
    }),
  );
}

const current = (path: string) =>
  links(path)
    .filter((link) => link.current)
    .map((link) => link.text);

describe("the sidebar", () => {
  it("lists the pages of each section under it", () => {
    expect(links("/dashboard").map(({ text, href }) => [text, href])).toEqual([
      ["Impulza", "/dashboard"],
      ["Dashboard", "/dashboard"],
      ["Overview", "/dashboard"],
      ["Board", "/dashboard/board"],
      ["Businesses", "/businesses"],
      ["Settings", "/settings"],
      ["Outreach & prices", "/settings"],
      ["Templates", "/settings/templates"],
      ["Zoe", "/settings/zoe"],
      ["Services", "/settings/services"],
    ]);
  });

  it.each([
    ["/dashboard", "Overview"],
    ["/dashboard/board", "Board"],
    ["/businesses", "Businesses"],
    ["/businesses/b1", "Businesses"],
    ["/settings", "Outreach & prices"],
    ["/settings/templates", "Templates"],
    ["/settings/services", "Services"],
  ])("marks one link as the current page at %s", (path, label) => {
    expect(current(path)).toEqual([label]);
  });

  it("marks the section of the current page", () => {
    const active = links("/dashboard/board").filter((link) => link.active);
    expect(active.map((link) => link.text)).toEqual(["Dashboard"]);
  });
});

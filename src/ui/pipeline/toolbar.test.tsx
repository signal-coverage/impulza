import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NO_FILTERS, type Filters } from "@/src/domain/pipeline";
import type { AppRouter } from "@/src/server/trpc/router";
import { BusinessToolbar } from "@/src/ui/pipeline/BusinessToolbar";
import { SearchQueue } from "@/src/ui/pipeline/SearchQueue";
import { TRPCProvider, type Outputs } from "@/src/ui/trpc";

type Target = Outputs["targets"]["list"][number];

const target = (
  id: string,
  category: string,
  zone: string,
  overrides: Partial<Target> = {},
): Target => ({
  id,
  category,
  zone,
  active: true,
  lastRunAt: "2026-12-12T15:00:00.000Z",
  zonePlaceId: null,
  radiusKm: null,
  ...overrides,
});

const queue = [
  target("t1", "panadería", "Palermo"),
  target("t2", "gimnasio", "Lanús", { lastRunAt: null }),
  target("t3", "florería", "Almagro", { active: false }),
];

function render({
  targets,
  filters = NO_FILTERS,
  loading = false,
  zones,
}: {
  targets?: Target[];
  filters?: Filters;
  loading?: boolean;
  zones?: Outputs["targets"]["zones"];
}) {
  const client = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://unused" })],
  });
  const queryClient = new QueryClient();
  const trpc = createTRPCOptionsProxy<AppRouter>({ client, queryClient });
  if (targets) queryClient.setQueryData(trpc.targets.list.queryKey(), targets);
  if (zones) queryClient.setQueryData(trpc.targets.zones.queryKey(), zones);
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={client} queryClient={queryClient}>
        <SearchQueue filters={filters} onFilters={() => {}} />
        <BusinessToolbar
          options={{ categories: ["kiosco"], zones: ["Belgrano"] }}
          loading={loading}
          filters={filters}
          onFilters={() => {}}
          onFind={() => {}}
          finding={false}
        />
      </TRPCProvider>
    </QueryClientProvider>,
  ).replace(/<!-- -->/g, "");
}

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The select under this label. */
const select = (html: string, label: string) =>
  html
    .split('data-slot="select"')
    .slice(1)
    .find((found) => found.includes(`>${label}</span>`))
    ?.match(/^[\s\S]*?<\/select>/)?.[0] ?? "";

const button = (html: string, text: string) =>
  html
    .match(/<button[\s\S]*?<\/button>/g)
    ?.find((found) => found.includes(text)) ?? "";

describe("the targets", () => {
  it("are a section of their own, outside the toolbar of the filters", () => {
    const html = render({ targets: queue });
    const section = html.slice(0, html.indexOf('role="toolbar"'));
    expect(section).toMatch(/<section[^>]*aria-label="Targets"/);
    expect(section).toContain('aria-label="Search targets"');
    expect(html.slice(section.length)).not.toContain(
      'aria-label="Search targets"',
    );
  });

  it("come after the fields that add one", () => {
    const html = render({ targets: queue });
    expect(html.indexOf('aria-label="Add a search target"')).toBeLessThan(
      html.indexOf('aria-label="Search targets"'),
    );
  });

  it("lists each target with when it was searched and whether it is paused", () => {
    const text = textOf(render({ targets: queue }));
    expect(text).toContain("panadería · Palermo Last searched 12 Dec");
    expect(text).toContain("gimnasio · Lanús Never searched");
    expect(text).toContain("florería · Almagro Paused");
  });

  it("says which one is searched next", () => {
    expect(textOf(render({ targets: queue }))).toContain(
      "Next search: gimnasio · Lanús",
    );
    expect(
      textOf(render({ targets: [{ ...queue[0], active: false }] })),
    ).toContain("Next search: none, every target is paused");
  });

  it("can pause, resume and remove each one", () => {
    const html = render({ targets: queue });
    expect(html).toContain('aria-label="Search panadería in Palermo"');
    expect(html).toContain('aria-label="Remove florería in Almagro"');
  });

  it("can take a new one", () => {
    const html = render({ targets: queue });
    expect(button(html, "New target")).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Add a search target"');
  });

  it("says so when there is none", () => {
    const text = textOf(render({ targets: [] }));
    expect(text).toContain("No targets yet.");
    expect(text).not.toContain("Next search");
  });

  it("marks the target the list is filtered by", () => {
    const html = render({
      targets: queue,
      filters: { ...NO_FILTERS, category: "panadería", zone: "Palermo" },
    });
    expect(button(html, "panadería · Palermo")).toContain(
      'aria-pressed="true"',
    );
    expect(button(html, "gimnasio · Lanús")).toContain('aria-pressed="false"');
  });
});

describe("a target with a location", () => {
  const located = [
    target("t1", "panadería", "San Martín", {
      zonePlaceId: "z1",
      radiusKm: 5,
    }),
    target("t2", "gimnasio", "Lanús", { zonePlaceId: "z2" }),
  ];
  const zones = { z1: "San Martín, Mendoza", z2: "Lanús, Buenos Aires" };

  it("shows its radius and which place it is, crediting Google Maps", () => {
    const text = textOf(render({ targets: located, zones }));
    expect(text).toContain("panadería · San Martín · 5 km");
    expect(text).toContain("San Martín, Mendoza");
    expect(text).toContain("gimnasio · Lanús Lanús, Buenos Aires");
    expect(text).toContain("Google Maps");
  });

  it("names the radius in the controls of the target", () => {
    const html = render({ targets: located, zones });
    expect(html).toContain(
      'aria-label="Remove panadería in San Martín within 5 km"',
    );
  });

  it("credits nobody when nothing of Google's is shown", () => {
    expect(textOf(render({ targets: queue }))).not.toContain("Google Maps");
  });
});

describe("the filters of the list", () => {
  it("are a toolbar", () => {
    const html = render({ targets: queue });
    expect(html).toMatch(
      /role="toolbar"[^>]*aria-label="Filters"|aria-label="Filters"[^>]*role="toolbar"/,
    );
  });

  it("hold the search for new businesses, even while loading", () => {
    for (const loading of [false, true]) {
      const html = render({ targets: queue, loading });
      const toolbar = html.slice(html.indexOf('role="toolbar"'));
      expect(button(toolbar, "Find businesses")).not.toBe("");
    }
  });

  it("offer the categories and zones of businesses and targets", () => {
    const html = render({ targets: queue });
    for (const value of ["kiosco", "panadería", "gimnasio"]) {
      expect(select(html, "Category")).toContain(`value="${value}"`);
    }
    for (const value of ["Belgrano", "Palermo", "Lanús"]) {
      expect(select(html, "Zone")).toContain(`value="${value}"`);
    }
    expect(select(html, "Offer")).toContain("Redesign");
  });

  it("can be cleared only when something is filtered", () => {
    expect(button(render({ targets: queue }), "Clear filters")).toContain(
      'disabled=""',
    );
    const filtered = render({
      targets: queue,
      filters: { ...NO_FILTERS, zone: "Palermo" },
    });
    expect(button(filtered, "Clear filters")).not.toContain('disabled=""');
  });

  it("are on their way until the businesses arrive", () => {
    const html = render({ targets: queue, loading: true });
    expect(html).toContain("Loading the filters");
    expect(html).not.toContain("<select");
  });
});

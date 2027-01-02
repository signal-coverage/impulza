import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NO_FILTERS, type Filters } from "@/src/domain/pipeline";
import type { AppRouter } from "@/src/server/trpc/router";
import { BusinessToolbar } from "@/src/ui/pipeline/BusinessToolbar";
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
}: {
  targets?: Target[];
  filters?: Filters;
  loading?: boolean;
}) {
  const client = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://unused" })],
  });
  const queryClient = new QueryClient();
  const trpc = createTRPCOptionsProxy<AppRouter>({ client, queryClient });
  if (targets) queryClient.setQueryData(trpc.targets.list.queryKey(), targets);
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={client} queryClient={queryClient}>
        <BusinessToolbar
          options={{ categories: ["kiosco"], zones: ["Belgrano"] }}
          loading={loading}
          filters={filters}
          onFilters={() => {}}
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

describe("the search queue", () => {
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

describe("the filters of the list", () => {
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

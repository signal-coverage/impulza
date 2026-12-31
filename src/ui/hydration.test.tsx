import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/src/ports/store";
import type { AppRouter } from "@/src/server/trpc/router";
import { StatBand } from "@/src/ui/pipeline/StatBand";
import { OutreachSettings } from "@/src/ui/settings/OutreachSettings";
import { ServicesView } from "@/src/ui/settings/ServicesView";
import { Sidebar } from "@/src/ui/Sidebar";
import { TRPCProvider } from "@/src/ui/trpc";

// The sidebar and the pages share one query cache and hydrate separately, so
// one of them can already hold data when the other renders for the first time.
// `renderToString` renders like that first pass: the cache must be ignored.
function renderWithFullCache(page: ReactNode): string {
  const queryClient = new QueryClient();
  const trpcClient = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://unused" })],
  });
  const api = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  queryClient.setQueryData(api.stats.get.queryKey(), {
    days: [{ date: "2026-12-27", contacted: 2, replied: 1 }],
    successRate: 0.5,
    waiting: 3,
    receivedArs: 1000,
    reversedArs: 0,
    funnel: {
      steps: [{ id: "contacted", count: 2, fromPrevious: null }],
      reversed: 0,
    },
  });
  queryClient.setQueryData(api.settings.get.queryKey(), {
    settings: DEFAULT_SETTINGS,
    services: [
      {
        name: "Database",
        enables: "",
        purpose: "Keeps businesses.",
        configured: false,
        variables: [{ name: "DATABASE_URL", set: false }],
        optional: [],
      },
    ],
    keys: { blocked: null },
    toSetUp: [],
    demo: true,
    missing: {
      search: [],
      send: [],
      reply: [],
      payments: [],
      templates: [],
      alerts: [],
    },
  });

  return renderToString(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {page}
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

describe("first render with data already cached", () => {
  it("keeps the dashboard summary in its loading state", () => {
    const html = renderWithFullCache(<StatBand />);
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("Summary");
  });

  it("keeps the sidebar without counts or the demo note", () => {
    const html = renderWithFullCache(<Sidebar />);
    expect(html).not.toContain("Waiting for you");
    expect(html).not.toContain("Demo mode");
  });

  it("keeps the settings pages loading", () => {
    const outreach = renderWithFullCache(<OutreachSettings />);
    expect(outreach).toMatch(/<h1[^>]*>Outreach &amp; prices<\/h1>/);
    expect(outreach).toContain('aria-busy="true"');
    expect(outreach).not.toContain("Sending and prices");

    const services = renderWithFullCache(<ServicesView />);
    expect(services).toContain('aria-busy="true"');
    expect(services).not.toContain("DATABASE_URL");
  });
});

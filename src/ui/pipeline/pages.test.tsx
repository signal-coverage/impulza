import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import BoardRoute from "@/app/(panel)/dashboard/board/page";
import OverviewRoute from "@/app/(panel)/dashboard/page";
import { BusinessList } from "@/src/ui/pipeline/BusinessList";
import type { AppRouter } from "@/src/server/trpc/router";
import { Board } from "@/src/ui/pipeline/Board";
import { COLUMNS } from "@/src/ui/pipeline/view";
import { TRPCProvider } from "@/src/ui/trpc";

// Only works while Next is serving a request.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

function render(node: ReactNode): string {
  const client = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://unused" })],
  });
  const queryClient = new QueryClient();
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={client} queryClient={queryClient}>
        {node}
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

describe("the dashboard pages", () => {
  it("has the summary on the overview, without the board", () => {
    const html = render(<OverviewRoute />);
    expect(html).toMatch(/<h1[^>]*>Overview<\/h1>/);
    expect(html).toContain(">Me</button>");
    expect(html).not.toContain("Find businesses");
    expect(html).toContain("Loading the summary");
    expect(html).not.toContain("Negotiation");
  });

  it("has the columns on the board, without the summary", () => {
    const html = render(<BoardRoute />);
    expect(html).toMatch(/<h1[^>]*>Board<\/h1>/);
    expect(html).not.toContain("Find businesses");
    expect(html).toContain('aria-label="Search by business name"');
    for (const { title } of COLUMNS) expect(html).toContain(title);
    expect(html).not.toContain("Loading the summary");
  });
});

describe("the businesses page", () => {
  const html = () => render(<BusinessList />);

  it("has the filters, then the targets, above the list", () => {
    const page = html();
    expect(page).toContain('aria-label="Search by business name"');
    const toolbar = page.indexOf('role="toolbar"');
    const targets = page.indexOf('aria-label="Targets"');
    expect(toolbar).toBeGreaterThan(-1);
    expect(targets).toBeGreaterThan(toolbar);
    expect(targets).toBeLessThan(page.indexOf("Loading businesses"));
  });

  it("filters in one place only, unlike the board", () => {
    const menu = /<button[^>]*>(?:(?!<\/button>)[\s\S])*Filters<\/button>/;
    expect(html()).not.toMatch(menu);
    expect(render(<BoardRoute />)).toMatch(menu);
  });
});

describe("Board", () => {
  const board = (loading: boolean) =>
    renderToStaticMarkup(
      <Board
        views={COLUMNS.map(() => ({ limit: 10, reversed: false }))}
        loading={loading}
        fetching={false}
        actions={{ takeOver: () => {}, markLost: () => {} }}
        onReverse={() => {}}
        onMore={() => {}}
      />,
    );

  it("draws cards on the way instead of saying a column is empty", () => {
    expect(board(true)).toContain('aria-busy="true"');
    expect(board(true)).not.toContain("No businesses here yet.");
    expect(board(false)).toContain("No businesses here yet.");
  });
});

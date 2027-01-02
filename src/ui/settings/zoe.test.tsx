import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SERVICE_QUOTE_REPLY } from "@/src/domain/services";
import type { AppRouter } from "@/src/server/trpc/router";
import { SECTIONS } from "@/src/ui/navigation";
import { ZoeForm } from "@/src/ui/settings/ZoeForm";
import { TRPCProvider } from "@/src/ui/trpc";

function render(editable: boolean) {
  const queryClient = new QueryClient();
  const client = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://localhost/trpc" })],
  });
  createTRPCOptionsProxy<AppRouter>({ client, queryClient });
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={client} queryClient={queryClient}>
        <ZoeForm
          values={{
            quoteMessage: SERVICE_QUOTE_REPLY,
            defaultMessage: SERVICE_QUOTE_REPLY,
            replyStyle: "balanced",
            editable,
          }}
        />
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

describe("Zoe's settings", () => {
  it("has its own page in Settings", () => {
    const pages = SECTIONS.flatMap<{ href: string; label: string }>(
      (section) => [...(section.pages ?? [])],
    );
    expect(pages).toContainEqual({ href: "/settings/zoe", label: "Zoe" });
  });

  it("shows the message and the reply style", () => {
    const html = render(true);
    expect(html).toContain("Message for additional services");
    expect(html).toContain("se cotiza aparte");
    expect(html).toContain("Reply style");
    expect(html).toContain("Balanced");
    expect(html).toContain("Restore default");
  });

  it("is read only for anyone but the owner", () => {
    const html = render(false);
    expect(html).toContain("Only the owner");
    expect(html).not.toContain("Restore default");
    expect(html).not.toContain(">Save<");
  });
});

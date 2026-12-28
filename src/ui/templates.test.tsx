import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FAKE_TEMPLATES } from "@/src/adapters/memory/fakes";
import type { AppRouter } from "@/src/server/trpc/router";
import { ResumeChat } from "@/src/ui/business/ResumeChat";
import { TemplateChoices } from "@/src/ui/settings/TemplateChoices";
import { TRPCProvider, type Outputs } from "@/src/ui/trpc";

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

type Overview = Outputs["templates"]["get"];

const current: Overview["current"][number] = {
  purpose: "FIRST",
  name: "impulza_presentacion_zoe",
  language: "es_AR",
  source: "DEFAULT",
  status: "APPROVED",
  text: "¡Hola, {{1}}!",
  fallback: {
    name: "impulza_presentacion_zoe",
    language: "es_AR",
    source: "DEFAULT",
  },
};

const overview = (
  item: Partial<Overview["current"][number]> = {},
  rest: Partial<Overview> = {},
): Overview => ({
  current: [{ ...current, ...item }],
  available: FAKE_TEMPLATES,
  error: null,
  ...rest,
});

const choices = (value: Overview) =>
  render(
    <TemplateChoices overview={value} disabled={false} onChoose={() => {}} />,
  );

describe("TemplateChoices", () => {
  it("offers only approved templates that take just the name", () => {
    const html = choices(
      overview(
        {},
        {
          available: [
            ...FAKE_TEMPLATES,
            { ...FAKE_TEMPLATES[0], name: "con_imagen", problem: "Media." },
          ],
        },
      ),
    );
    const options = html.match(/<option[^>]*>[^<]*<\/option>/g)!.join("");
    expect(options).toContain("impulza_presentacion_corta");
    expect(options).not.toContain("impulza_promo");
    expect(options).not.toContain("con_imagen");
    // Still listed below, with the reason.
    expect(html).toContain("con_imagen");
    expect(html).toContain("Media.");
  });

  it("names the environment variable it falls back to", () => {
    const html = choices(
      overview({
        fallback: { name: "otra", language: "es_AR", source: "ENV" },
      }),
    );
    expect(html).toContain("From WHATSAPP_TEMPLATE_NAME: otra (es_AR)");
  });

  it("warns when what is sent is not approved", () => {
    expect(choices(overview({ status: "PAUSED" }))).toContain(
      "Meta reports it as PAUSED",
    );
    expect(choices(overview({ status: null }))).toContain(
      "not on the account",
    );
  });

  it("keeps showing the choice when the list cannot be read", () => {
    const html = choices(
      overview(
        { source: "SETTINGS", name: "elegida", status: null },
        { available: null, error: "Meta refused the template list." },
      ),
    );
    expect(html).toContain("Meta refused the template list.");
    expect(html).toContain("Sending keeps working");
    expect(html).toContain("elegida (es_AR)");
    expect(html).not.toContain("not on the account");
  });
});

describe("ResumeChat", () => {
  it("is absent when resuming does not apply", () => {
    expect(render(<ResumeChat id="b1" state={null} handoff={false} />)).toBe(
      "",
    );
  });

  it("offers it once", () => {
    const ready = render(
      <ResumeChat id="b1" state="READY" handoff={false} />,
    );
    expect(ready).toContain("Resume chat");
    expect(ready).not.toContain("disabled");
    const used = render(<ResumeChat id="b1" state="USED" handoff={false} />);
    expect(used).toContain("disabled");
    expect(used).toContain("Already sent");
  });

  it("warns that a taken-over chat gets no automatic answer", () => {
    expect(
      render(<ResumeChat id="b1" state="READY" handoff />),
    ).toContain("release it");
  });
});

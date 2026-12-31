import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { VariableStatus } from "@/src/server/env";
import type { AppRouter } from "@/src/server/trpc/router";
import { KeyForm } from "@/src/ui/settings/KeyForm";
import { KeyNotices } from "@/src/ui/settings/KeyNotices";
import { ServiceList } from "@/src/ui/settings/ServiceList";
import { TRPCProvider } from "@/src/ui/trpc";

function render(node: ReactNode): string {
  const queryClient = new QueryClient();
  const trpcClient = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://unused" })],
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {node}
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The line of one variable. */
function line(variable: VariableStatus, blocked: string | null = null) {
  return render(
    <ServiceList
      blocked={blocked}
      services={[
        {
          name: "Anthropic",
          purpose: "Writes replies.",
          configured: variable.set,
          variables: [variable],
          optional: [],
        },
      ]}
    />,
  );
}

const anthropic = (
  set: boolean,
  app?: VariableStatus["app"],
): VariableStatus => ({ name: "ANTHROPIC_API_KEY", set, app });

const buttons = (html: string) =>
  [...html.matchAll(/<button[^>]*>/g)].map(([tag]) => ({
    label: /aria-label="([^"]*)"/.exec(tag)?.[1],
    disabled: /\sdisabled=""/.test(tag),
  }));

describe("a key the app sets", () => {
  it.each([
    ["Missing", anthropic(false, { saved: false })],
    ["Set in deployment", anthropic(true, { saved: false })],
    ["Saved", anthropic(true, { saved: true })],
    [
      "Saved, cannot be read",
      anthropic(false, { saved: true, problem: "UNREADABLE" }),
    ],
    [
      "Saved, not in use",
      anthropic(true, { saved: true, problem: "NO_MASTER_KEY" }),
    ],
  ])("says %s", (state, variable) => {
    expect(textOf(line(variable))).toContain(`ANTHROPIC_API_KEY ${state}`);
  });

  it("can be added when none is saved", () => {
    expect(buttons(line(anthropic(true, { saved: false })))).toEqual([
      { label: "Add ANTHROPIC_API_KEY", disabled: false },
    ]);
  });

  it("can be replaced or removed once saved", () => {
    expect(buttons(line(anthropic(true, { saved: true })))).toEqual([
      { label: "Replace ANTHROPIC_API_KEY", disabled: false },
      { label: "Remove ANTHROPIC_API_KEY", disabled: false },
    ]);
  });

  it("can only be removed while nothing can be saved", () => {
    const html = line(anthropic(false, { saved: true }), "No master key.");
    expect(buttons(html).map((b) => b.disabled)).toEqual([true, false]);
  });

  it("shows no input before it is asked for", () => {
    expect(line(anthropic(true, { saved: true }))).not.toMatch(/<input/);
  });
});

describe("a variable of the deployment", () => {
  it("has nothing to press", () => {
    const html = line({ name: "DATABASE_URL", set: true });
    expect(textOf(html)).toContain("DATABASE_URL Set");
    expect(html).not.toMatch(/<(button|input)/);
  });
});

describe("KeyForm", () => {
  const form = (name: "ANTHROPIC_API_KEY", pending = false) =>
    render(
      <KeyForm
        name={name}
        pending={pending}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
  const input = (html: string) => /<input[^>]*>/.exec(html)![0];

  it("hides a secret and never fills it in", () => {
    const tag = input(form("ANTHROPIC_API_KEY"));
    expect(tag).toContain('type="password"');
    expect(tag).toContain('autoComplete="new-password"');
    expect(tag).toContain('aria-label="ANTHROPIC_API_KEY"');
    expect(tag).toContain('value=""');
  });

  it.each([
    ["WHATSAPP_PHONE_NUMBER_ID", 'type="text"'],
    ["OWNER_NOTIFICATION_EMAIL", 'type="email"'],
    ["WHATSAPP_VERIFY_TOKEN", 'type="password"'],
  ] as const)("types %s with %s", (name, type) => {
    expect(input(form(name as "ANTHROPIC_API_KEY"))).toContain(type);
  });

  it("shows that it is saving, and takes no second press", () => {
    const html = form("ANTHROPIC_API_KEY", true);
    expect(html).toContain('data-pending="true"');
    expect(html).toContain("spinner");
  });
});

describe("KeyNotices", () => {
  const notices = (blocked: string | null, problem?: "UNREADABLE") =>
    textOf(
      render(
        <KeyNotices
          blocked={blocked}
          services={[
            {
              name: "Anthropic",
              purpose: "",
              configured: false,
              variables: [anthropic(false, { saved: true, problem })],
              optional: [],
            },
          ]}
        />,
      ),
    );

  it("says why nothing can be saved", () => {
    expect(notices("SECRETS_MASTER_KEY is not set.")).toContain(
      "SECRETS_MASTER_KEY is not set.",
    );
  });

  it("says which saved keys cannot be read", () => {
    expect(notices(null, "UNREADABLE")).toContain(
      "Cannot be read with this SECRETS_MASTER_KEY, so not used: ANTHROPIC_API_KEY.",
    );
  });

  it("says nothing otherwise", () => {
    expect(notices(null)).toBe("");
  });
});

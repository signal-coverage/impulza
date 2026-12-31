import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SERVICE_KEYS, type ServiceKey } from "@/src/domain/serviceKey";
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

const inputs = (html: string) =>
  [...html.matchAll(/<input[^>]*>/g)].map(([tag]) => tag);

/** The input's box: the input and what is inside its border. */
function boxOf(html: string): string {
  const mark = html.indexOf('data-slot="input-group"');
  if (mark < 0) throw new Error("No input box");
  const start = html.lastIndexOf("<div", mark);
  let depth = 0;
  for (const tag of html.slice(start).matchAll(/<(\/?)div\b[^>]*>/g)) {
    depth += tag[1] ? -1 : 1;
    if (depth === 0) {
      return html.slice(start, start + tag.index + tag[0].length);
    }
  }
  throw new Error("The input box never closes");
}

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

  describe("and none is saved", () => {
    it.each([
      ["it is missing", anthropic(false, { saved: false })],
      ["the deployment has it", anthropic(true, { saved: false })],
    ])("has an empty input ready to type in when %s", (_, variable) => {
      const [input, ...others] = inputs(line(variable));
      expect(others).toEqual([]);
      expect(input).toContain('type="password"');
      expect(input).toContain('value=""');
      expect(input).toContain('aria-label="ANTHROPIC_API_KEY"');
      expect(input).not.toContain("placeholder");
    });

    it("has a button to show what is typed, and one to set it", () => {
      expect(buttons(line(anthropic(false, { saved: false })))).toEqual([
        { label: "Show ANTHROPIC_API_KEY", disabled: false },
        { label: "Set ANTHROPIC_API_KEY", disabled: false },
      ]);
    });

    it("has Set beside the input's box, not inside it", () => {
      const html = line(anthropic(false, { saved: false }));
      const box = boxOf(html);
      expect(box).toContain('aria-label="Show ANTHROPIC_API_KEY"');
      expect(box).not.toContain('aria-label="Set ANTHROPIC_API_KEY"');
      expect(html).toContain('aria-label="Set ANTHROPIC_API_KEY"');
    });

    it("takes nothing while nothing can be saved", () => {
      const html = line(anthropic(false, { saved: false }), "No master key.");
      expect(inputs(html)[0]).toContain('disabled=""');
      expect(buttons(html).map((b) => b.disabled)).toEqual([true, true]);
    });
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

  it("shows no input for a saved one before it is asked for", () => {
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
  const form = (
    name: ServiceKey,
    props: { pending?: boolean; onCancel?: () => void } = {},
  ) =>
    render(<KeyForm name={name} pending={false} onSave={vi.fn()} {...props} />);
  const input = (html: string) => inputs(html)[0];

  it.each(SERVICE_KEYS)("hides %s and never fills it in", (name) => {
    const tag = input(form(name));
    expect(tag).toContain('type="password"');
    expect(tag).toContain('autoComplete="new-password"');
    expect(tag).toContain(`aria-label="${name}"`);
    expect(tag).toContain('value=""');
    expect(tag).toContain('required=""');
    expect(tag).not.toContain("placeholder");
  });

  it.each([
    ["WHATSAPP_PHONE_NUMBER_ID", 'inputMode="numeric"'],
    ["OWNER_NOTIFICATION_EMAIL", 'inputMode="email"'],
  ] as const)("asks for the keyboard %s needs", (name, mode) => {
    expect(input(form(name))).toContain(mode);
  });

  it("can be cancelled only when there is something to go back to", () => {
    const cancel = { onCancel: vi.fn() };
    expect(textOf(form("ANTHROPIC_API_KEY"))).toBe("Set");
    expect(textOf(form("ANTHROPIC_API_KEY", cancel))).toBe("Set Cancel");
  });

  it("shows that it is saving, and takes no second press", () => {
    const html = form("ANTHROPIC_API_KEY", { pending: true });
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

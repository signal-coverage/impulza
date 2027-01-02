import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Missing } from "@/src/domain/capability";
import { createContainer } from "@/src/server/container";
import { readEnv } from "@/src/server/env";
import { appRouter, type AppRouter } from "@/src/server/trpc/router";
import { BusinessDetail } from "@/src/ui/business/BusinessDetail";
import { ReplyForm } from "@/src/ui/business/ReplyForm";
import { ResumeChat } from "@/src/ui/business/ResumeChat";
import { PageActions } from "@/src/ui/pipeline/PageActions";
import { OutreachSection } from "@/src/ui/settings/OutreachSection";
import { RunNow } from "@/src/ui/settings/RunNow";
import { TemplatesView } from "@/src/ui/settings/TemplatesView";
import { TRPCProvider } from "@/src/ui/trpc";

// Only works while Next is serving a request.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {} }),
}));
// A static render never gets past hydration: show what a browser would after.
vi.mock("@/src/ui/useAfterHydration", () => ({
  useAfterHydration: <T,>(value: T) => value,
}));

/** Real answers of the router, on the demo's sample data. */
const container = createContainer(readEnv({}));
const caller = appRouter.createCaller({ container, isOwner: true });
const settings = await caller.settings.get();
const templates = await caller.templates.get();
const [sample] = await container.store.listBusinesses();
// As it arrives in the browser: dates are strings.
const detail = JSON.parse(
  JSON.stringify(await caller.business.get({ id: sample.id })),
);

const NOTHING: Missing = {
  search: [],
  send: [],
  reply: [],
  payments: [],
  templates: [],
  alerts: [],
};

/** The screen of a user who has yet to set these keys. */
function render(
  node: ReactNode,
  missing: Partial<Missing> = {},
  /** False for a user who is not the owner. */
  editable = true,
) {
  const queryClient = new QueryClient();
  const client = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://unused" })],
  });
  const api = createTRPCOptionsProxy<AppRouter>({ client, queryClient });
  queryClient.setQueryData(api.settings.get.queryKey(), {
    ...settings,
    missing: { ...NOTHING, ...missing },
  });
  queryClient.setQueryData(api.templates.get.queryKey(), {
    ...templates,
    editable,
    ...(missing.templates && {
      available: null,
      error: "Template list is not configured",
    }),
  });
  queryClient.setQueryData(
    api.business.get.queryKey({ id: sample.id }),
    detail,
  );
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={client} queryClient={queryClient}>
        {node}
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/&gt;/g, ">")
    .replace(/&#x27;/g, "'")
    .trim();

/** The opening tag of the button with this text. */
function button(html: string, text: string): string {
  const match = [...html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].find(
    ([whole]) => textOf(whole) === text,
  );
  if (!match) throw new Error(`No button "${text}"`);
  return match[0].slice(0, match[0].indexOf(">") + 1);
}
const disabled = (tag: string) => /\sdisabled=""/.test(tag);

/** The inputs of the switches, in order. */
const switches = (html: string) =>
  [...html.matchAll(/<input[^>]*role="switch"[^>]*>/g)].map(([tag]) => tag);

const toServices = (html: string) => html.includes('href="/settings/services"');

const SEND = { send: ["WHATSAPP_TOKEN"] };
const SENDING_OFF =
  "Sending messages is off: WhatsApp is not set up in this deployment.";

describe("Find businesses", () => {
  const actions = <PageActions onFind={() => {}} finding={false} />;

  it("is off without the Places key, saying what to add and where", () => {
    const html = render(actions, { search: ["GOOGLE_PLACES_API_KEY"] });
    expect(disabled(button(html, "Find businesses"))).toBe(true);
    expect(textOf(html)).toContain(
      "Searching businesses is off: add Google Places API key",
    );
    expect(toServices(html)).toBe(true);
  });

  it("works with it, and says nothing", () => {
    const html = render(actions);
    expect(disabled(button(html, "Find businesses"))).toBe(false);
    expect(textOf(html)).not.toContain("is off");
  });
});

describe("writing to a client without WhatsApp", () => {
  it("has no reply to type or send", () => {
    const html = render(<ReplyForm id="a" />, SEND);
    expect(html).toMatch(/<textarea[^>]*disabled=""/);
    expect(disabled(button(html, "Send"))).toBe(true);
    expect(textOf(html)).toContain(SENDING_OFF);
    // There is nowhere in the app to add the number.
    expect(toServices(html)).toBe(false);
  });

  it("cannot resume a chat", () => {
    const resume = <ResumeChat id="a" state="READY" handoff={false} />;
    expect(disabled(button(render(resume, SEND), "Resume chat"))).toBe(true);
    expect(disabled(button(render(resume), "Resume chat"))).toBe(false);
  });
});

describe("a business without the keys of Zoe and of payments", () => {
  const page = <BusinessDetail id={sample.id} />;

  it("says that Zoe does not answer and that no link can be made", () => {
    const text = textOf(
      render(page, {
        reply: ["OPENAI_API_KEY"],
        payments: ["MERCADOPAGO_ACCESS_TOKEN"],
      }),
    );
    expect(text).toContain("Zoe does not answer: add OpenAI API key");
    expect(text).toContain(
      "Payment links are off: add Mercado Pago access token",
    );
  });

  it("says nothing with them", () => {
    expect(textOf(render(page))).not.toContain("is off");
  });
});

describe("the daily run button", () => {
  const run = <RunNow paused={false} />;

  it("is off without WhatsApp", () => {
    const html = render(run, SEND);
    expect(disabled(button(html, "Send today's messages"))).toBe(true);
  });

  it("works without the Places key, but says it will not search", () => {
    const html = render(run, { search: ["GOOGLE_PLACES_API_KEY"] });
    expect(disabled(button(html, "Send today's messages"))).toBe(false);
    expect(textOf(html)).toContain("Searching businesses is off");
  });
});

describe("Settings > Outreach", () => {
  const section = (paused: boolean, followUpEnabled = false) => (
    <OutreachSection
      settings={{ ...settings.settings, paused, followUpEnabled }}
    />
  );

  it("cannot turn outreach or follow-ups on without WhatsApp", () => {
    const html = render(section(true), SEND);
    expect(switches(html).map(disabled)).toEqual([true, true]);
    expect(textOf(html)).toContain(SENDING_OFF);
  });

  it("can still turn them off", () => {
    const html = render(section(false, true), SEND);
    expect(switches(html).map(disabled)).toEqual([false, false]);
  });

  it("says what else is off, once each", () => {
    const text = textOf(
      render(section(true), {
        ...SEND,
        reply: ["ANTHROPIC_API_KEY"],
        payments: ["MERCADOPAGO_ACCESS_TOKEN"],
        alerts: ["RESEND_API_KEY"],
      }),
    );
    for (const off of [
      "Sending messages is off",
      "Zoe does not answer",
      "Payment links are off",
      "Email alerts are off",
    ]) {
      expect(text.split(off)).toHaveLength(2);
    }
  });

  it("is as before with every key", () => {
    const html = render(section(true));
    expect(switches(html).map(disabled)).toEqual([false, false]);
    expect(textOf(html)).not.toContain("is off");
  });
});

describe("Settings > Templates", () => {
  const selects = /<button[^>]*data-slot="select-trigger"[^>]*>/g;

  const off = {
    templates: ["WHATSAPP_TOKEN", "WHATSAPP_BUSINESS_ACCOUNT_ID"],
  };

  it("has nothing to choose or create without the account", () => {
    const html = render(<TemplatesView />, off);
    expect(disabled(button(html, "New template"))).toBe(true);
    expect(html.match(selects)!.every(disabled)).toBe(true);
    expect(textOf(html)).toContain(
      "Templates cannot be listed or edited: WhatsApp is not set up in this deployment.",
    );
    expect(toServices(html)).toBe(false);
    // Said once, by the line, not again as a failure.
    expect(textOf(html)).not.toContain("is not configured");
    expect(textOf(html)).not.toContain("Sending keeps working");
  });

  it("is as before with it", () => {
    const html = render(<TemplatesView />);
    expect(disabled(button(html, "New template"))).toBe(false);
    expect(html.match(selects)!.some(disabled)).toBe(false);
    expect(html).toContain('aria-label="Edit ');
  });

  it("lets a user who is not the owner see and choose them only", () => {
    const html = render(<TemplatesView />, {}, false);
    expect(textOf(html)).not.toContain("New template");
    expect(html).not.toContain('aria-label="Edit ');
    expect(html.match(selects)!.some(disabled)).toBe(false);
    expect(textOf(html)).toContain("On the account");
    expect(textOf(html)).toContain("Only the owner can create and edit");
  });
});

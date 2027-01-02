/** The setup page: what has to be typed before the panel opens. */
import { randomBytes } from "node:crypto";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemorySecrets } from "@/src/adapters/memory/secrets";
import { SERVICE_KEYS, type ServiceKey } from "@/src/domain/serviceKey";
import { createContainers } from "@/src/server/container";
import { readEnv } from "@/src/server/env";
import { appRouter, type AppRouter } from "@/src/server/trpc/router";
import { leadsToSetup } from "@/src/ui/SetupGate";
import { SetupView } from "@/src/ui/settings/SetupView";
import { TRPCProvider, type Outputs } from "@/src/ui/trpc";

// A static render never gets past hydration: show what a browser would after.
vi.mock("@/src/ui/useAfterHydration", () => ({
  useAfterHydration: <T,>(value: T) => value,
}));
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ signOut: async () => {} }),
}));

// Development with a Places key in the deployment: live, and not the demo.
const VARIABLES = {
  NODE_ENV: "development",
  GOOGLE_PLACES_API_KEY: "env-places",
  SECRETS_MASTER_KEY: randomBytes(32).toString("base64"),
};

const VALUES: Partial<Record<ServiceKey, string>> = {
  GOOGLE_PLACES_API_KEY: "places",
  ANTHROPIC_API_KEY: "anthropic",
  MERCADOPAGO_ACCESS_TOKEN: "mp",
  MERCADOPAGO_WEBHOOK_SECRET: "mp-secret",
};

/** What the page is given, after saving these. */
async function settingsWith(
  saved: ServiceKey[] = [],
  variables: Record<string, string> = VARIABLES,
) {
  const containers = createContainers(readEnv(variables), {
    secrets: createMemorySecrets(),
  });
  for (const name of saved) {
    await (await containers.get()).keys.save(name, VALUES[name]!);
  }
  const container = await containers.get();
  return appRouter.createCaller({ container, isOwner: true }).settings.get();
}

function render(data: Outputs["settings"]["get"]) {
  const queryClient = new QueryClient();
  const client = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://unused" })],
  });
  const api = createTRPCOptionsProxy<AppRouter>({ client, queryClient });
  queryClient.setQueryData(api.settings.get.queryKey(), data);
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={client} queryClient={queryClient}>
        <SetupView />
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

/** The text of each field's line, by the name of its variable. */
const fields = (html: string) =>
  new Map(
    [...html.matchAll(/<li[^>]*data-key="([A-Z_]+)"[\s\S]*?<\/li>/g)].map(
      ([line, name]) => [name, textOf(line)],
    ),
  );

/** The opening tag of the button with this text. */
function button(html: string, text: string) {
  const match = [...html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].find(
    ([whole]) => textOf(whole) === text,
  );
  return match?.[0].slice(0, match[0].indexOf(">") + 1);
}
const disabled = (tag = "") => /\sdisabled=""/.test(tag);

describe("the setup page", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("marks what is required and what is not", async () => {
    const lines = fields(render(await settingsWith()));
    const marked = (mark: string) =>
      [...lines]
        .filter(([, text]) => text.includes(mark))
        .map(([name]) => name);

    expect(marked("Required")).toEqual(Object.keys(VALUES));
    expect(marked("Optional")).toEqual([
      "MERCADOPAGO_PAYER_EMAIL",
      "RESEND_API_KEY",
      "OWNER_NOTIFICATION_EMAIL",
      "NOTIFICATION_FROM_EMAIL",
    ]);
  });

  it("marks the required ones in orange", async () => {
    const html = render(await settingsWith());
    const badge = /<span class="([^"]*)">Required<\/span>/.exec(html);
    expect(badge?.[1].split(" ")).toEqual(
      expect.arrayContaining(["border-impulse", "text-ember"]),
    );
  });

  it("says what each field is for", async () => {
    const lines = fields(render(await settingsWith()));
    expect(lines.get("MERCADOPAGO_WEBHOOK_SECRET")).toContain(
      "Proves that payment notices come from Mercado Pago.",
    );
    for (const name of lines.keys()) {
      expect(SERVICE_KEYS).toContain(name);
      expect(lines.get(name)).toMatch(/\.( |$)/);
    }
  });

  it("says what is still missing, and cannot be finished before", async () => {
    const html = render(await settingsWith(["GOOGLE_PLACES_API_KEY"]));

    expect(textOf(html)).toContain(
      "Still missing: Zoe's replies, Mercado Pago",
    );
    expect(disabled(button(html, "Finish setup"))).toBe(true);
    expect(fields(html).get("GOOGLE_PLACES_API_KEY")).toContain("Saved");
    expect(fields(html).get("ANTHROPIC_API_KEY")).toContain("Missing");
  });

  // Or "Set in deployment" would read as done.
  it("shows a required key as missing though the deployment has it", async () => {
    const line = fields(render(await settingsWith())).get(
      "GOOGLE_PLACES_API_KEY",
    );
    expect(line).toContain("Missing");
    expect(line).not.toContain("Set in deployment");
  });

  it("does not call an optional key missing", async () => {
    const lines = fields(render(await settingsWith()));
    expect(lines.get("RESEND_API_KEY")).toContain("Not set");
    expect(lines.get("RESEND_API_KEY")).not.toContain("Missing");
  });

  it("can be finished once every required key is saved", async () => {
    const html = render(
      await settingsWith(Object.keys(VALUES) as ServiceKey[]),
    );
    expect(disabled(button(html, "Finish setup"))).toBe(false);
    expect(textOf(html)).not.toContain("Still missing");
  });

  it("cannot be skipped", async () => {
    expect(textOf(render(await settingsWith()))).not.toMatch(/skip/i);
  });

  it.each([
    ["without a master key", { ...VARIABLES, SECRETS_MASTER_KEY: "" }],
    ["in demo mode", { NODE_ENV: "development" }],
  ])("lets the user through %s, saying why", async (_, variables) => {
    const data = await settingsWith([], variables);
    const html = render(data);

    expect(textOf(html)).toContain(data.keys.blocked);
    expect(textOf(html)).not.toContain("Still missing");
    expect(disabled(button(html, "Go to the panel"))).toBe(false);
  });

  it("has a way to sign out where there is a sign-in", async () => {
    const data = await settingsWith();
    expect(button(render(data), "Sign out")).toBeUndefined();

    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk");
    expect(button(render(data), "Sign out")).toBeDefined();
  });
});

describe("leaving the keys behind", () => {
  it("leads to the setup while a required one is not saved", () => {
    expect(leadsToSetup("/dashboard", ["ANTHROPIC_API_KEY"])).toBe(true);
    expect(leadsToSetup("/businesses/a", ["ANTHROPIC_API_KEY"])).toBe(true);
  });

  // Removing a key to type another must not pull the page away.
  it("does not from the page where they are typed", () => {
    expect(leadsToSetup("/settings/services", ["ANTHROPIC_API_KEY"])).toBe(
      false,
    );
  });

  it("does not with all of them saved, or before that is known", () => {
    expect(leadsToSetup("/dashboard", [])).toBe(false);
    expect(leadsToSetup("/dashboard", undefined)).toBe(false);
  });
});

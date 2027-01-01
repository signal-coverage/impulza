/** No page the user reads shows the ID of an environment variable. */
import { randomBytes } from "node:crypto";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { ComponentType, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createMemorySecrets } from "@/src/adapters/memory/secrets";
import { SERVICE_KEYS, type ServiceKey } from "@/src/domain/serviceKey";
import { createContainers } from "@/src/server/container";
import { readEnv } from "@/src/server/env";
import { appRouter, type AppRouter } from "@/src/server/trpc/router";
import { ServicesView } from "@/src/ui/settings/ServicesView";
import { SetupView } from "@/src/ui/settings/SetupView";
import { TRPCProvider, type Outputs } from "@/src/ui/trpc";

// A static render never gets past hydration: show what a browser would after.
vi.mock("@/src/ui/useAfterHydration", () => ({
  useAfterHydration: <T,>(value: T) => value,
}));
// A closed dialog renders nothing: show what it would say once open.
vi.mock("@/src/ui/ConfirmDialog", () => ({
  ConfirmDialog: ({
    heading,
    children,
  }: {
    heading: string;
    children: ReactNode;
  }) => (
    <div>
      <h3>{heading}</h3>
      {children}
    </div>
  ),
}));

const VARIABLE_ID = /\b[A-Z0-9]+(_[A-Z0-9]+)+\b/;

const newMasterKey = () => randomBytes(32).toString("base64");
const MASTER_KEY = newMasterKey();
const VARIABLES = {
  NODE_ENV: "development",
  GOOGLE_PLACES_API_KEY: "env-places",
  SECRETS_MASTER_KEY: MASTER_KEY,
};

const valueOf = (name: ServiceKey) =>
  name.endsWith("EMAIL") ? "someone@example.com" : "value";

/** What the pages are given once every key is saved and then read with these. */
async function settingsWith(
  variables: Record<string, string>,
  saved: readonly ServiceKey[] = [],
) {
  const secrets = createMemorySecrets();
  if (saved.length > 0) {
    const containers = createContainers(readEnv(VARIABLES), { secrets });
    for (const name of saved) {
      await (await containers.get()).keys.save(name, valueOf(name));
    }
  }
  const containers = createContainers(readEnv(variables), { secrets });
  const container = await containers.get();
  return appRouter.createCaller({ container, isOwner: true }).settings.get();
}

function render(Page: ComponentType, data: Outputs["settings"]["get"]) {
  const queryClient = new QueryClient();
  const client = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://unused" })],
  });
  const api = createTRPCOptionsProxy<AppRouter>({ client, queryClient });
  queryClient.setQueryData(api.settings.get.queryKey(), data);
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={client} queryClient={queryClient}>
        <Page />
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

/** Everything a user can read or have read to them. */
const readable = (html: string) => [
  html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
  ...[
    ...html.matchAll(/\s(?:aria-label|title|placeholder|alt)="([^"]*)"/g),
  ].map(([, value]) => value),
];

describe.each([
  ["the setup page", SetupView],
  ["the services page", ServicesView],
])("%s", (_, Page) => {
  it.each([
    ["with nothing saved", () => settingsWith(VARIABLES)],
    ["with every key saved", () => settingsWith(VARIABLES, SERVICE_KEYS)],
    [
      "with keys it cannot read",
      () =>
        settingsWith(
          { ...VARIABLES, SECRETS_MASTER_KEY: newMasterKey() },
          SERVICE_KEYS,
        ),
    ],
    [
      "without a master key",
      () =>
        settingsWith({ ...VARIABLES, SECRETS_MASTER_KEY: "" }, SERVICE_KEYS),
    ],
    [
      "with a master key that is not one",
      () => settingsWith({ ...VARIABLES, SECRETS_MASTER_KEY: "too-short" }),
    ],
    ["in demo mode", () => settingsWith({ NODE_ENV: "development" })],
  ])("shows no variable ID %s", async (_, data) => {
    const html = render(Page, await data());
    // The keys are there, under their names.
    expect(html).toContain("Anthropic API key");
    expect(readable(html).filter((text) => VARIABLE_ID.test(text))).toEqual([]);
  });
});

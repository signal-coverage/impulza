/** The panel leads to the setup until it is done, which sends nobody away. */
import type { ReactElement } from "react";
import { prerender } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PanelLayout from "@/app/(panel)/layout";
import WelcomeLayout from "@/app/(setup)/layout";
import WelcomePage from "@/app/(setup)/welcome/page";
import { setupDue } from "@/src/server/setup";

const session = vi.hoisted(() => ({ userId: "user_1" as string | null }));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: session.userId }),
}));
// Without a publishable key in the client bundle there is no provider to need.
vi.mock("@/src/ui/auth/AppClerkProvider", () => ({
  AppClerkProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/src/server/setup", async (original) => ({
  ...(await original<object>()),
  setupDue: vi.fn(),
}));
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ signOut: async () => {} }),
}));
// All of these only work while Next is serving a request.
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: () => {} }),
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));

async function render(page: ReactElement) {
  const errors: string[] = [];
  const { prelude } = await prerender(page, {
    onError: (error) => {
      errors.push((error as Error).message);
    },
  });
  return { errors, html: await new Response(prelude).text() };
}

const panel = <PanelLayout>The dashboard</PanelLayout>;
const welcome = (
  <WelcomeLayout>
    <WelcomePage />
  </WelcomeLayout>
);

describe("the setup gate", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk");
    vi.stubEnv("CLERK_SECRET_KEY", "sk");
    vi.stubEnv("OWNER_CLERK_USER_ID", "user_1");
    session.userId = "user_1";
    vi.mocked(setupDue).mockResolvedValue(true);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(setupDue).mockReset();
  });

  it("goes from the panel to the setup", async () => {
    expect((await render(panel)).errors).toEqual(["redirect /welcome"]);
  });

  it("stays on the panel once the setup is done", async () => {
    vi.mocked(setupDue).mockResolvedValue(false);
    const { errors, html } = await render(panel);
    expect(errors).toEqual([]);
    expect(html).toContain("The dashboard");
  });

  // Or finishing it would be the only way out of a loop.
  it("is not sent from the setup anywhere, done or not", async () => {
    const { errors, html } = await render(welcome);
    expect(errors).toEqual([]);
    expect(html).toContain("Set up Impulza");
    expect(html).toContain("Sign out");
    expect(html).not.toContain("Skip");
    expect(setupDue).not.toHaveBeenCalled();
  });

  it("keeps the setup from anyone who is not signed in", async () => {
    session.userId = null;
    expect((await render(welcome)).errors).toEqual(["redirect /sign-in"]);
  });
});

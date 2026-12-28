import { isValidElement, type ReactElement, type ReactNode } from "react";
import { prerender } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NotAuthorizedPage from "@/app/not-authorized/page";
import SetupPage from "@/app/setup/page";
import { AppClerkProvider } from "@/src/ui/auth/AppClerkProvider";
import { SidebarShell } from "@/src/ui/Sidebar";

// The dashboard lives at /dashboard: "/" is the public landing page, so nothing
// that means "go to the panel" may point there.

const session = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: session.userId }),
}));
// Both only work while Next is serving a request.
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));

/** Where rendering the page redirects to. */
async function redirectOf(page: ReactElement): Promise<string | undefined> {
  const errors: string[] = [];
  await prerender(page, {
    onError: (error) => {
      errors.push((error as Error).message);
    },
  });
  return errors[0];
}

describe("the way into the panel", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk");
    vi.stubEnv("CLERK_SECRET_KEY", "sk");
    vi.stubEnv("OWNER_CLERK_USER_ID", "user_1");
    session.userId = "user_1";
  });
  afterEach(() => vi.unstubAllEnvs());

  it("leads from /setup to the dashboard once the keys are set", async () => {
    await expect(redirectOf(<SetupPage />)).resolves.toBe(
      "redirect /dashboard",
    );
  });

  it("leads the owner from /not-authorized to the dashboard", async () => {
    await expect(redirectOf(<NotAuthorizedPage />)).resolves.toBe(
      "redirect /dashboard",
    );
  });

  it("is where Clerk goes after signing in or up", () => {
    const provider = AppClerkProvider({ children: null });
    expect(isValidElement(provider)).toBe(true);
    expect((provider as ReactElement<Record<string, ReactNode>>).props).toEqual(
      expect.objectContaining({
        signInFallbackRedirectUrl: "/dashboard",
        signUpFallbackRedirectUrl: "/dashboard",
      }),
    );
  });

  it("is what the sidebar links to and marks as current", async () => {
    const { prelude } = await prerender(<SidebarShell path="/dashboard" />);
    const html = await new Response(prelude).text();
    expect(html).toContain("Impulza");
    expect(html).not.toContain('href="/"');
    expect(html).toMatch(
      /aria-current="page"[^>]*href="\/dashboard"|href="\/dashboard"[^>]*aria-current="page"/,
    );
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  });
});

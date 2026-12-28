import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest, type NextFetchEvent } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { config, proxy } from "@/proxy";

const session = vi.hoisted(() => ({ userId: null as string | null }));

// Clerk is the outside service: this stands in for its session check and keeps
// its contract (the handler gets `auth`, returning nothing lets the request on).
vi.mock("@clerk/nextjs/server", async () => {
  const { NextResponse } = await import("next/server");
  type Auth = () => Promise<{
    userId: string | null;
    redirectToSignIn: () => Response;
  }>;
  return {
    clerkMiddleware:
      (
        handler: (auth: Auth, request: NextRequest) => Promise<unknown>,
        options: { signInUrl: string },
      ) =>
      async (request: NextRequest) => {
        const auth: Auth = async () => ({
          userId: session.userId,
          redirectToSignIn: () =>
            NextResponse.redirect(new URL(options.signInUrl, request.url)),
        });
        return (await handler(auth, request)) ?? NextResponse.next();
      },
  };
});

const run = async (path: string) => {
  const response = await proxy(
    new NextRequest(`http://localhost:3000${path}`),
    {} as NextFetchEvent,
  );
  const location = response?.headers.get("location");
  return location
    ? `-> ${new URL(location).pathname}`
    : `${response?.status ?? 200}`;
};

const matches = (path: string) =>
  unstable_doesMiddlewareMatch({
    config,
    url: `http://localhost:3000${path}`,
  });

const panel = ["/dashboard", "/settings", "/businesses", "/businesses/1"];

describe("proxy", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ...panel,
    "/api/trpc/pipeline.list",
    "/sign-in",
    "/sign-up",
    "/setup",
    "/not-authorized",
  ])("runs for %s", (path) => expect(matches(path)).toBe(true));

  // Meta and search crawlers carry no cookies: these pages must not meet Clerk,
  // which may answer a first visit with a handshake redirect.
  it.each(["/", "/privacy", "/?utm_source=meta", "/privacy?lang=es"])(
    "never runs for the public page %s",
    (path) => expect(matches(path)).toBe(false),
  );

  // The exception is for those two pages only, not for what starts like them.
  it.each(["/privacy-settings", "/privacy/export", "/dashboard/privacy"])(
    "still runs for %s",
    (path) => expect(matches(path)).toBe(true),
  );

  it.each([
    "/api/webhooks/whatsapp",
    "/api/webhooks/mercadopago",
    "/api/inngest",
    "/p/some-token",
    "/p/some-token/styles.css",
    "/d/some-token",
    "/robots.txt",
    "/favicon.ico",
    "/icon.svg",
    "/apple-icon.png",
  ])("leaves the public path %s alone", (path) => {
    expect(matches(path)).toBe(false);
  });

  describe.each(["development", "production"])(
    "without Clerk keys in %s",
    (mode) => {
      beforeEach(() => {
        vi.stubEnv("NODE_ENV", mode);
        vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
        vi.stubEnv("CLERK_SECRET_KEY", "");
        session.userId = "user_1";
      });

      it.each([...panel, "/sign-in", "/sign-up", "/not-authorized"])(
        "sends %s to the setup page",
        async (path) => expect(await run(path)).toBe("-> /setup"),
      );

      it("serves the setup page", async () => {
        expect(await run("/setup")).toBe("200");
      });

      it("leaves the API to answer for itself", async () => {
        expect(await run("/api/trpc/pipeline.list")).toBe("200");
      });
    },
  );

  describe("with Clerk keys", () => {
    beforeEach(() => {
      vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk");
      vi.stubEnv("CLERK_SECRET_KEY", "sk");
      vi.stubEnv("OWNER_CLERK_USER_ID", "user_1");
      session.userId = null;
    });

    it.each([...panel, "/not-authorized"])(
      "sends a signed-out visit to %s to sign in",
      async (path) => expect(await run(path)).toBe("-> /sign-in"),
    );

    it.each(["/sign-in", "/sign-in/factor-one", "/sign-up", "/setup"])(
      "serves %s to anyone",
      async (path) => expect(await run(path)).toBe("200"),
    );

    it.each(panel)("sends another user from %s away", async (path) => {
      session.userId = "user_2";
      expect(await run(path)).toBe("-> /not-authorized");
    });

    it("shows another user the not-authorized page", async () => {
      session.userId = "user_2";
      expect(await run("/not-authorized")).toBe("200");
    });

    it("treats everybody as another user while no owner is set", async () => {
      vi.stubEnv("OWNER_CLERK_USER_ID", "");
      session.userId = "user_1";
      expect(await run("/dashboard")).toBe("-> /not-authorized");
    });

    it.each(panel)("lets the owner open %s", async (path) => {
      session.userId = "user_1";
      expect(await run(path)).toBe("200");
    });
  });
});

import { clerkMiddleware } from "@clerk/nextjs/server";
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";
import { gate, type Access } from "@/src/server/access";
import { accessFor } from "@/src/server/auth";
import { clerkConfigured, readEnv } from "@/src/server/env";

const AUTH_PAGE = /^\/sign-(in|up)(\/|$)/;

/** Where this request has to go instead, or null to serve it. */
function detour(pathname: string, access: Access) {
  // The API answers with its own error instead of redirecting a fetch.
  if (pathname.startsWith("/api/") || pathname === "/setup") return null;
  const to = gate(access);
  // Signing in is how you get past the gate, once there are keys for it.
  if (to !== "/setup" && AUTH_PAGE.test(pathname)) return null;
  return to === pathname ? null : to;
}

const redirectTo = (request: NextRequest, path: string) =>
  NextResponse.redirect(new URL(path, request.url));

const withClerk = clerkMiddleware(
  async (auth, request) => {
    const { userId, redirectToSignIn } = await auth();
    const to = detour(request.nextUrl.pathname, accessFor(readEnv(), userId));
    if (!to) return;
    // Clerk's own redirect comes back to the page that was asked for.
    return to === "/sign-in" ? redirectToSignIn() : redirectTo(request, to);
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const env = readEnv();
  if (clerkConfigured(env)) return withClerk(request, event);
  // Without keys Clerk must not run at all: there is nobody to ask.
  const to = detour(request.nextUrl.pathname, accessFor(env, null));
  return to ? redirectTo(request, to) : NextResponse.next();
}

// Webhooks, previews and downloads are public and never go through here.
export const config = {
  matcher: [
    "/((?!_next/|favicon.ico|robots.txt|p/|d/|api/webhooks/|api/inngest).*)",
  ],
};

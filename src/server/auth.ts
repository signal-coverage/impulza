// The smoke test replaces this file in its copy of the app (e2e/serve.mjs), so
// every export here needs its counterpart in e2e/auth.fake.ts.
import type { Access } from "@/src/server/access";
import { clerkConfigured, type Env } from "@/src/server/env";

/** Without both Clerk keys nobody gets in, in any environment. */
export function accessFor(env: Env, userId: string | null): Access {
  if (!clerkConfigured(env)) return { state: "unconfigured" };
  if (!userId) return { state: "signed-out" };
  return userId === env.ownerClerkUserId
    ? { state: "owner", userId }
    : { state: "forbidden", userId };
}

/** Must run in a request that went through the proxy. */
export async function readAccess(env: Env): Promise<Access> {
  if (!clerkConfigured(env)) return accessFor(env, null);
  const { auth } = await import("@clerk/nextjs/server");
  const { userId } = await auth();
  return accessFor(env, userId);
}

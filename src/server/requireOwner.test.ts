import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireOwner } from "@/src/server/requireOwner";

const session = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: session.userId }),
}));
// Both only work while Next is serving a request.
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));

describe("requireOwner", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk");
    vi.stubEnv("CLERK_SECRET_KEY", "sk");
    vi.stubEnv("OWNER_CLERK_USER_ID", "user_1");
    session.userId = null;
  });
  afterEach(() => vi.unstubAllEnvs());

  it("lets the owner render", async () => {
    session.userId = "user_1";
    await expect(requireOwner()).resolves.toBeUndefined();
  });

  it("sends a signed-out visitor to sign in", async () => {
    await expect(requireOwner()).rejects.toThrow("redirect /sign-in");
  });

  it("sends another user to the not-authorized page", async () => {
    session.userId = "user_2";
    await expect(requireOwner()).rejects.toThrow("redirect /not-authorized");
  });

  it("sends everyone to setup without Clerk keys", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "");
    session.userId = "user_1";
    await expect(requireOwner()).rejects.toThrow("redirect /setup");
  });
});

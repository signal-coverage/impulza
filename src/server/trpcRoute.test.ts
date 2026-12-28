import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/trpc/[trpc]/route";

const session = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: session.userId }),
}));

const listPipeline = () =>
  GET(new Request("http://localhost:3000/api/trpc/pipeline.list"));

const reset = () => {
  vi.unstubAllEnvs();
  // The container keeps the environment it was built with.
  delete (globalThis as { queTeVean?: unknown }).queTeVean;
};

describe("/api/trpc without Clerk keys", () => {
  afterEach(reset);

  it.each(["development", "production"])(
    "answers UNAUTHORIZED in %s",
    async (mode) => {
      vi.stubEnv("NODE_ENV", mode);
      vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
      vi.stubEnv("CLERK_SECRET_KEY", "");
      vi.stubEnv("DATABASE_URL", "");

      const response = await listPipeline();

      expect(response.status).toBe(401);
      expect((await response.json()).error.data.code).toBe("UNAUTHORIZED");
    },
  );
});

describe("/api/trpc with Clerk keys", () => {
  afterEach(reset);

  it.each([
    ["a signed-out visitor", null],
    ["another user", "user_2"],
  ])("answers UNAUTHORIZED to %s", async (_, userId) => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk");
    vi.stubEnv("CLERK_SECRET_KEY", "sk");
    vi.stubEnv("OWNER_CLERK_USER_ID", "user_1");
    vi.stubEnv("DATABASE_URL", "");
    session.userId = userId;

    const response = await listPipeline();

    expect(response.status).toBe(401);
  });
});

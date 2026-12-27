import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/trpc/[trpc]/route";

describe("/api/trpc without Clerk keys", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    // The container keeps the environment it was built with.
    delete (globalThis as { queTeVean?: unknown }).queTeVean;
  });

  it.each(["development", "production"])(
    "answers UNAUTHORIZED in %s",
    async (mode) => {
      vi.stubEnv("NODE_ENV", mode);
      vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
      vi.stubEnv("CLERK_SECRET_KEY", "");
      vi.stubEnv("DATABASE_URL", "");

      const response = await GET(
        new Request("http://localhost:3000/api/trpc/pipeline.list"),
      );

      expect(response.status).toBe(401);
      expect((await response.json()).error.data.code).toBe("UNAUTHORIZED");
    },
  );
});

import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";

describe("next.config", () => {
  // Keyless mode would create a Clerk application on its own in development.
  it("turns Clerk's keyless mode off", () => {
    expect(nextConfig.env?.NEXT_PUBLIC_CLERK_KEYLESS_DISABLED).toBe("1");
  });
});

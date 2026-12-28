import { describe, expect, it } from "vitest";
import { createInngestClient } from "@/src/adapters/inngest/client";

describe("the Inngest app", () => {
  // Inngest keys its functions and runs by this id.
  it("is registered as Impulza", () => {
    expect(createInngestClient({}).id).toBe("impulza");
  });
});

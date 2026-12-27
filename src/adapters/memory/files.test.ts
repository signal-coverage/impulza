import { describe, expect, it } from "vitest";
import { createMemoryFiles } from "@/src/adapters/memory/files";

describe("memory files", () => {
  it("returns what was stored, as a copy", async () => {
    const files = createMemoryFiles();
    const bytes = new Uint8Array([1, 2]);
    await files.put("a/b.png", bytes, "image/png");
    bytes[0] = 9;
    expect(await files.get("a/b.png")).toEqual(new Uint8Array([1, 2]));
    expect(await files.get("a/c.png")).toBeNull();
  });
});

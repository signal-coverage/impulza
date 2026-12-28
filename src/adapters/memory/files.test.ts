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

  it("removes everything under a prefix, and nothing else", async () => {
    const files = createMemoryFiles();
    const bytes = new Uint8Array([1]);
    for (const key of ["clients/b1/a.png", "clients/b1/b.png", "clients/b10/a.png"]) {
      await files.put(key, bytes, "image/png");
    }
    await files.removeByPrefix("clients/b1/");
    await files.removeByPrefix("clients/b1/");
    expect(await files.get("clients/b1/a.png")).toBeNull();
    expect(await files.get("clients/b1/b.png")).toBeNull();
    expect(await files.get("clients/b10/a.png")).toEqual(bytes);
  });
});

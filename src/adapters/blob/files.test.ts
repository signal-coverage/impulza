import { describe, expect, it, vi } from "vitest";
import { createBlobFiles } from "@/src/adapters/blob/files";

const bytes = new Uint8Array([1, 2, 3]);

type Page = { blobs: { url: string }[]; cursor?: string; hasMore: boolean };

function setup(stored: Uint8Array | null = bytes, pages: Page[] = []) {
  const sdk = {
    put: vi.fn(async () => ({})),
    list: vi.fn(async () => pages.shift() ?? { blobs: [], hasMore: false }),
    del: vi.fn(async () => {}),
    get: vi.fn(async () =>
      stored && {
        statusCode: 200,
        stream: new Response(new Uint8Array(stored)).body,
      },
    ),
  };
  return { sdk, files: createBlobFiles("blob-token", sdk as never) };
}

describe("blob files", () => {
  it("stores privately under the exact key, replacing it", async () => {
    const { sdk, files } = setup();
    await files.put("deliveries/o1.zip", bytes, "application/zip");
    expect(sdk.put).toHaveBeenCalledWith(
      "deliveries/o1.zip",
      Buffer.from(bytes),
      {
        access: "private",
        token: "blob-token",
        contentType: "application/zip",
        addRandomSuffix: false,
        allowOverwrite: true,
      },
    );
  });

  it("reads the latest bytes", async () => {
    const { sdk, files } = setup();
    expect(await files.get("a.zip")).toEqual(bytes);
    expect(sdk.get).toHaveBeenCalledWith("a.zip", {
      access: "private",
      token: "blob-token",
      useCache: false,
    });
  });

  it("removes every page of files under a prefix", async () => {
    const { sdk, files } = setup(bytes, [
      { blobs: [{ url: "u1" }, { url: "u2" }], cursor: "next", hasMore: true },
      { blobs: [{ url: "u3" }], hasMore: false },
    ]);
    await files.removeByPrefix("clients/b1/");
    expect(sdk.list.mock.calls).toEqual([
      [{ prefix: "clients/b1/", token: "blob-token" }],
      [{ prefix: "clients/b1/", token: "blob-token", cursor: "next" }],
    ]);
    expect(sdk.del.mock.calls).toEqual([
      [["u1", "u2"], { token: "blob-token" }],
      [["u3"], { token: "blob-token" }],
    ]);
  });

  it("deletes nothing when the prefix holds nothing", async () => {
    const { sdk, files } = setup();
    await files.removeByPrefix("clients/b1/");
    expect(sdk.del).not.toHaveBeenCalled();
  });

  // An empty prefix would match the whole store.
  it("refuses an empty prefix", async () => {
    const { sdk, files } = setup();
    await expect(files.removeByPrefix("")).rejects.toThrow();
    expect(sdk.list).not.toHaveBeenCalled();
  });

  it("returns null for a missing file", async () => {
    expect(await setup(null).files.get("a.zip")).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";
import { createBlobFiles } from "@/src/adapters/blob/files";

const bytes = new Uint8Array([1, 2, 3]);

function setup(stored: Uint8Array | null = bytes) {
  const sdk = {
    put: vi.fn(async () => ({})),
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

  it("returns null for a missing file", async () => {
    expect(await setup(null).files.get("a.zip")).toBeNull();
  });
});

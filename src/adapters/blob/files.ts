import { get, put } from "@vercel/blob";
import type { FileStorage } from "@/src/ports/files";

/** Private Vercel Blob storage: nothing is readable without the token. */
export function createBlobFiles(
  token: string,
  sdk: { put: typeof put; get: typeof get } = { put, get },
): FileStorage {
  return {
    async put(key, bytes, contentType) {
      await sdk.put(key, Buffer.from(bytes), {
        access: "private",
        token,
        contentType,
        addRandomSuffix: false,
        allowOverwrite: true,
      });
    },
    async get(key) {
      const found = await sdk.get(key, {
        access: "private",
        token,
        useCache: false,
      });
      if (!found?.stream) return null;
      return new Uint8Array(await new Response(found.stream).arrayBuffer());
    },
  };
}

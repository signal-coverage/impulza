import { del, get, list, put } from "@vercel/blob";
import type { FileStorage } from "@/src/ports/files";

/** Private Vercel Blob storage: nothing is readable without the token. */
export function createBlobFiles(
  token: string,
  sdk: {
    put: typeof put;
    get: typeof get;
    list: typeof list;
    del: typeof del;
  } = { put, get, list, del },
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
    async removeByPrefix(prefix) {
      if (!prefix) throw new Error("An empty prefix would remove every file");
      let cursor: string | undefined;
      do {
        const page = await sdk.list({ prefix, token, ...(cursor && { cursor }) });
        const urls = page.blobs.map((blob) => blob.url);
        if (urls.length > 0) await sdk.del(urls, { token });
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
    },
  };
}

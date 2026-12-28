import type { FileStorage } from "@/src/ports/files";

/** For development and tests: files live as long as the process. */
export function createMemoryFiles(): FileStorage {
  const files = new Map<string, Uint8Array>();
  return {
    async put(key, bytes) {
      files.set(key, bytes.slice());
    },
    async get(key) {
      return files.get(key)?.slice() ?? null;
    },
    async removeByPrefix(prefix) {
      if (!prefix) throw new Error("An empty prefix would remove every file");
      for (const key of [...files.keys()]) {
        if (key.startsWith(prefix)) files.delete(key);
      }
    },
  };
}

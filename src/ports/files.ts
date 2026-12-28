/** Private file storage. Putting an existing key replaces it. */
export interface FileStorage {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  /**
   * Removes every file whose key starts with the prefix, which cannot be empty.
   * Safe to repeat.
   */
  removeByPrefix(prefix: string): Promise<void>;
}

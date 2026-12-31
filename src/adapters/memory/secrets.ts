import type { SecretStore, SealedSecret } from "@/src/ports/secrets";

/**
 * Keys in memory, for tests: one SecretStore per user over shared rows, like a
 * database two instances of the app read.
 */
export function createMemorySecrets() {
  const rows = new Map<string, Map<string, SealedSecret>>();
  const of = (userId: string) => {
    const own = rows.get(userId) ?? new Map<string, SealedSecret>();
    rows.set(userId, own);
    return own;
  };
  return (userId: string): SecretStore => ({
    list: async () => [...of(userId).values()].map((row) => ({ ...row })),
    put: async (secret) => {
      of(userId).set(secret.name, { ...secret });
    },
    remove: async (name) => {
      of(userId).delete(name);
    },
  });
}

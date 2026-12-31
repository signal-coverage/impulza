import { hasSqlState } from "@/src/adapters/prisma/sqlState";
import type { SecretStore } from "@/src/ports/secrets";
import type { Db } from "@/src/prisma/db";

const UNDEFINED_TABLE = "42P01";

/** The SecretStore of one user: it reads and writes only their rows. */
export function createPrismaSecretStore(db: Db, userId: string): SecretStore {
  const { UserSecret } = db.orm.public;
  const own = UserSecret.where({ userId });

  return {
    async list() {
      try {
        const rows = await own.all();
        return rows.map(({ name, value, keyVersion }) => ({
          name,
          value,
          keyVersion,
        }));
      } catch (error) {
        if (hasSqlState(error, UNDEFINED_TABLE)) return null;
        throw error;
      }
    },
    async put({ name, value, keyVersion }) {
      await UserSecret.upsert({
        create: { userId, name, value, keyVersion },
        update: { value, keyVersion },
        conflictOn: ["userId", "name"],
      });
    },
    async remove(name) {
      await own.where({ name }).deleteAll();
    },
  };
}

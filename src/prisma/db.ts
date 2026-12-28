import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d";
import contractJson from "./contract.json" with { type: "json" };
import { pinSslMode } from "./sslMode";

export const contract = contractFromJson<Contract>(contractJson);

/**
 * A client for the given database. Nothing connects until the first query, so
 * importing this module needs no DATABASE_URL.
 */
export function createDb(url: string) {
  return postgres({ contract, url: pinSslMode(url) });
}

export type Db = ReturnType<typeof createDb>;

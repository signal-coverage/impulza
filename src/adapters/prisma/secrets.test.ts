import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPrismaSecretStore } from "@/src/adapters/prisma/secrets";
import {
  prisma,
  startPostgres,
  truncate,
  type TestPostgres,
} from "@/src/adapters/prisma/testDatabase";
import { createDb, type Db } from "@/src/prisma/db";

let postgres: TestPostgres;
let db: Db;

beforeAll(async () => {
  postgres = await startPostgres();
  await prisma(postgres.url, "db", "init");
  db = createDb(postgres.url);
}, 120_000);

afterAll(async () => {
  await db?.close();
  await postgres?.stop();
});

beforeEach(() => truncate(postgres.pglite));

const secret = (name: string, value: string) => ({
  name,
  value,
  keyVersion: 1,
});

const sorted = async (userId: string) =>
  (await createPrismaSecretStore(db, userId).list())!.sort((a, b) =>
    a.name.localeCompare(b.name),
  );

describe("the secrets of a user", () => {
  it("are added, replaced and removed one by one", async () => {
    const store = createPrismaSecretStore(db, "owner");
    expect(await store.list()).toEqual([]);

    await store.put(secret("A", "one"));
    await store.put(secret("B", "two"));
    await store.put(secret("A", "three"));
    expect(await sorted("owner")).toEqual([
      secret("A", "three"),
      secret("B", "two"),
    ]);

    await store.remove("A");
    await store.remove("A");
    expect(await sorted("owner")).toEqual([secret("B", "two")]);
  });

  it("are not read, replaced or removed by another user", async () => {
    const mine = createPrismaSecretStore(db, "alice");
    const theirs = createPrismaSecretStore(db, "bob");
    await mine.put(secret("A", "alice's"));

    expect(await theirs.list()).toEqual([]);
    await theirs.put(secret("A", "bob's"));
    await theirs.remove("A");

    expect(await sorted("alice")).toEqual([secret("A", "alice's")]);
  });

  it("survive two saves at once", async () => {
    const store = createPrismaSecretStore(db, "owner");
    await Promise.all([
      store.put(secret("A", "one")),
      store.put(secret("A", "two")),
    ]);
    expect(await store.list()).toHaveLength(1);
  });
});

// The code may be deployed before the migration is run.
describe("a database without the table", () => {
  it("says so instead of failing", async () => {
    await postgres.pglite.exec(`ALTER TABLE "UserSecret" RENAME TO "Kept"`);
    try {
      expect(await createPrismaSecretStore(db, "owner").list()).toBeNull();
    } finally {
      await postgres.pglite.exec(`ALTER TABLE "Kept" RENAME TO "UserSecret"`);
    }
  });

  it("does not hide any other failure", async () => {
    const unreachable = createDb("postgresql://x:x@127.0.0.1:1/x");
    await expect(
      createPrismaSecretStore(unreachable, "owner").list(),
    ).rejects.toThrow();
    await unreachable.close();
  });
});

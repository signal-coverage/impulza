import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { linkOwner } from "@/src/adapters/prisma/owner";
import {
  prisma,
  startPostgres,
  truncate,
  type TestPostgres,
} from "@/src/adapters/prisma/testDatabase";
import { OWNER_USER_ID } from "@/src/domain/user";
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

const users = async () =>
  (await postgres.pglite.query('SELECT * FROM "User"')).rows;

describe("linkOwner", () => {
  it("creates the owner on a database the migrations did not fill", async () => {
    await linkOwner(db, "user_1");
    expect(await users()).toMatchObject([
      { id: OWNER_USER_ID, role: "ADMIN", clerkUserId: "user_1" },
    ]);
  });

  // Moving to a Clerk production instance issues new ids.
  it("moves the owner to their new Clerk id, keeping the rest", async () => {
    await linkOwner(db, "user_1");
    await postgres.pglite.exec(`UPDATE "User" SET "assistantName" = 'Zoe'`);
    await linkOwner(db, "user_2");
    await linkOwner(db, "user_2");
    expect(await users()).toMatchObject([
      { id: OWNER_USER_ID, clerkUserId: "user_2", assistantName: "Zoe" },
    ]);
  });
});

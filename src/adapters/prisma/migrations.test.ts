import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaStore } from "@/src/adapters/prisma/store";
import { createDb, type Db } from "@/src/prisma/db";

// The committed migrations, applied to a database that already holds data, the
// way `prisma db migrate` upgrades production. PGlite stands in for it.

/** The schema before emails, designs and reversals. */
const PREVIOUS =
  "dd5aaa4c44d390ceab3f7d5d1b40cd7f1c67c7a0d1ed8313ba7f4be503f55113";

let pglite: PGlite;
let server: PGLiteSocketServer;
let db: Db;
let url: string;

async function migrate(...args: string[]): Promise<void> {
  const require = createRequire(import.meta.url);
  const cli = join(
    dirname(require.resolve("prisma/package.json")),
    "dist/prisma.js",
  );
  await promisify(execFile)(
    process.execPath,
    [cli, "db", "migrate", "--db", url, ...args],
    {
      env: {
        ...process.env,
        // The test must not depend on, or read, the developer's .env file.
        DOTENV_CONFIG_PATH: "no-env-file",
        CHECKPOINT_DISABLE: "1",
        DO_NOT_TRACK: "1",
        PRISMA_DISABLE_TELEMETRY: "1",
        CI: "true",
      },
    },
  );
}

beforeAll(async () => {
  pglite = await PGlite.create();
  server = new PGLiteSocketServer({ db: pglite, port: 0, maxConnections: 20 });
  await server.start();
  url = `postgresql://postgres:postgres@${server.getServerConn()}/postgres`;
}, 120_000);

afterAll(async () => {
  await db?.close();
  await server?.stop();
  await pglite?.close();
});

describe("the committed migrations", () => {
  it("upgrade a database with data without losing or inventing any", async () => {
    await migrate("--to", PREVIOUS);
    // Rows as the previous version wrote them.
    await pglite.exec(`
      INSERT INTO "Business"
        ("id", "placeId", "state", "offer", "category", "zone", "handoff", "createdAt")
      VALUES ('b1', 'p1', 'PAID', 'LANDING', 'bakery', 'Palermo', false, now());
      INSERT INTO "Order"
        ("id", "businessId", "amountArs", "status", "downloadToken", "createdAt")
      VALUES ('o1', 'b1', 150000, 'PAID', 'd1', now());
    `);

    await migrate();

    db = createDb(url);
    const store = createPrismaStore(db);
    const business = await store.getBusiness("b1");
    expect(business).toMatchObject({ state: "PAID" });
    expect(business).not.toHaveProperty("design");
    expect(business).not.toHaveProperty("payerEmail");
    expect(await store.getOrder("o1")).not.toHaveProperty("reversal");

    await store.updateBusiness("b1", { payerEmail: "ana@example.com" });
    const reversal = {
      kind: "REFUNDED" as const,
      amountArs: 150_000,
      at: new Date("2026-12-29T12:00:00Z"),
    };
    await store.recordReversal("o1", reversal);
    expect((await store.getBusiness("b1"))?.payerEmail).toBe("ana@example.com");
    expect((await store.getOrder("o1"))?.reversal).toEqual(reversal);
  }, 120_000);
});

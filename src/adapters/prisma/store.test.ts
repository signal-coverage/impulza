import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { describeStoreContract } from "@/src/adapters/memory/storeContract";
import { createPrismaStore } from "@/src/adapters/prisma/store";
import type { Store } from "@/src/ports/store";
import { createDb, type Db } from "@/src/prisma/db";

// An in-process PostgreSQL (PGlite) served over a local socket, with the schema
// created by the same `prisma db init` a real database gets.

const TABLES = [
  "Business",
  "Audit",
  "Message",
  "Preview",
  "Order",
  "OptOut",
  "SearchTarget",
  "Settings",
];

let pglite: PGlite;
let server: PGLiteSocketServer;
let db: Db;
let store: Store;

async function initSchema(url: string): Promise<void> {
  const require = createRequire(import.meta.url);
  const cli = join(
    dirname(require.resolve("prisma/package.json")),
    "dist/prisma.js",
  );
  await promisify(execFile)(
    process.execPath,
    [cli, "db", "init", "--db", url],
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

async function emptyStore(): Promise<Store> {
  const names = TABLES.map((table) => `"${table}"`).join(", ");
  await pglite.exec(`TRUNCATE ${names} RESTART IDENTITY`);
  return store;
}

beforeAll(async () => {
  pglite = await PGlite.create();
  server = new PGLiteSocketServer({ db: pglite, port: 0, maxConnections: 20 });
  await server.start();
  const url = `postgresql://postgres:postgres@${server.getServerConn()}/postgres`;
  await initSchema(url);
  db = createDb(url);
  store = createPrismaStore(db);
}, 120_000);

afterAll(async () => {
  await db?.close();
  await server?.stop();
  await pglite?.close();
});

describeStoreContract("prisma on PGlite", emptyStore);

const business = (placeId: string) => ({
  placeId,
  state: "NEW" as const,
  offer: "REDESIGN" as const,
  category: "bakery",
  zone: "Palermo",
  phone: null,
  siteData: null,
  handoff: false,
  contactedAt: null,
  createdAt: new Date("2026-12-27T12:00:00.123Z"),
});

const order = (downloadToken: string) => ({
  businessId: "b1",
  // Above the range of a 32-bit integer.
  amountArs: 3_000_000_000,
  status: "PENDING" as const,
  preferenceId: null,
  paymentId: null,
  paymentUrl: null,
  downloadToken,
  createdAt: new Date("2026-12-27T12:00:00Z"),
});

describe("prisma store against a real database", () => {
  it("applies concurrent inserts of one placeId and one externalId once", async () => {
    const current = await emptyStore();
    const inserted = await Promise.all(
      Array.from({ length: 5 }, () =>
        current.insertBusiness(business("p-race")),
      ),
    );
    expect(inserted.filter(Boolean)).toHaveLength(1);

    const messages = await Promise.all(
      Array.from({ length: 5 }, () =>
        current.insertMessage({
          businessId: "b1",
          direction: "IN",
          author: "CLIENT",
          kind: "TEXT",
          body: "hola",
          externalId: "wamid.race",
          status: "RECEIVED",
          createdAt: new Date(),
        }),
      ),
    );
    expect(messages.filter(Boolean)).toHaveLength(1);
  });

  it("applies one payment once when webhooks race", async () => {
    const current = await emptyStore();
    const first = await current.insertOrder(order("d1"));
    const second = await current.insertOrder(order("d2"));

    const results = await Promise.all([
      current.markOrderPaid(first.id, "pay-1"),
      current.markOrderPaid(first.id, "pay-1"),
      current.markOrderPaid(second.id, "pay-1"),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await current.listOrders({ status: "PAID" })).toHaveLength(1);
  });

  it("records one of two reversals of an order that race", async () => {
    const current = await emptyStore();
    const saved = await current.insertOrder(order("d1"));
    await current.markOrderPaid(saved.id, "pay-1");
    const refund = {
      kind: "REFUNDED" as const,
      amountArs: 3_000_000_000,
      at: new Date("2026-12-29T12:00:00Z"),
    };
    const results = await Promise.all([
      current.recordReversal(saved.id, refund),
      current.recordReversal(saved.id, refund),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await current.getOrder(saved.id))?.reversal).toEqual(refund);
  });

  it("round-trips nulls, milliseconds, large amounts and nested JSON", async () => {
    const current = await emptyStore();
    const saved = await current.insertBusiness(business("p1"));
    expect(await current.getBusiness(saved!.id)).toEqual({
      id: saved!.id,
      ...business("p1"),
    });
    const siteData = { name: "La Espiga", services: ["pan"], photos: [] };
    await current.updateBusiness(saved!.id, { siteData });
    expect((await current.getBusiness(saved!.id))?.siteData).toEqual(siteData);
    await current.updateBusiness(saved!.id, { siteData: null });
    expect((await current.getBusiness(saved!.id))?.siteData).toBeNull();

    const created = await current.insertOrder(order("d1"));
    expect((await current.getOrder(created.id))?.amountArs).toBe(3_000_000_000);
    await current.updateSettings({
      priceLandingArs: 3_000_000_000,
      testRecipient: "+5491123456789",
    });
    await current.updateSettings({ testRecipient: null });
    expect(await current.getSettings()).toMatchObject({
      priceLandingArs: 3_000_000_000,
      testRecipient: null,
      paused: true,
    });
  });

  it("returns the record unchanged for an empty patch", async () => {
    const current = await emptyStore();
    const saved = await current.insertBusiness(business("p1"));
    expect(await current.updateBusiness(saved!.id, {})).toEqual(saved);
    await expect(current.updateBusiness("missing", {})).rejects.toThrow();
  });

  it("does not throw when a removed target is removed again", async () => {
    const current = await emptyStore();
    await expect(current.removeTarget("missing")).resolves.toBeUndefined();
    await expect(
      current.updateTarget("missing", { active: false }),
    ).rejects.toThrow();
  });
});
describe("deletion on a real database", () => {
  it("leaves nothing personal in the row kept for the placeId", async () => {
    const current = await emptyStore();
    const saved = await current.insertBusiness({
      ...business("p1"),
      phone: "+5491123456789",
      siteData: { name: "La Espiga" },
    });
    await current.updateBusiness(saved!.id, {
      payerEmail: "ana@example.com",
      design: "BOLD",
    });
    await current.removeBusiness(saved!.id);
    const { rows } = await pglite.query<Record<string, unknown>>(
      'SELECT * FROM "Business"',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      placeId: "p1",
      phone: null,
      siteData: null,
      category: "",
      zone: "",
      contactedAt: null,
      handoff: false,
      payerEmail: null,
      design: null,
    });
  });
});

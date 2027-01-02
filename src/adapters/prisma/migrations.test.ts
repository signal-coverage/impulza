import { readFileSync } from "node:fs";
import postgresClient from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import { afterEach, describe, expect, it } from "vitest";
import type { Contract as OldContract } from "@/migrations/snapshots/4fa1ebf9fd1f0d7f4b573ad54b06abb9035596663e9c65ef93a71221a63acfbe/contract";
import oldContractJson from "@/migrations/snapshots/4fa1ebf9fd1f0d7f4b573ad54b06abb9035596663e9c65ef93a71221a63acfbe/contract.json" with { type: "json" };
import type { Contract as ByUserContract } from "@/migrations/snapshots/31cddcdfab9e8354d409efe8d0b4a367564c78a1499799adb54cbc7381dcb1c5/contract";
import byUserContractJson from "@/migrations/snapshots/31cddcdfab9e8354d409efe8d0b4a367564c78a1499799adb54cbc7381dcb1c5/contract.json" with { type: "json" };
import type { Contract as KeysContract } from "@/migrations/snapshots/41626950193cecf23f740782157865bc2d5030652e70ebfe23220fb3312d0153/contract";
import keysContractJson from "@/migrations/snapshots/41626950193cecf23f740782157865bc2d5030652e70ebfe23220fb3312d0153/contract.json" with { type: "json" };
import { linkOwner } from "@/src/adapters/prisma/owner";
import { createPrismaSecretStore } from "@/src/adapters/prisma/secrets";
import { createPrismaStore } from "@/src/adapters/prisma/store";
import {
  prisma,
  startPostgres,
  type TestPostgres,
} from "@/src/adapters/prisma/testDatabase";
import { OWNER_USER_ID } from "@/src/domain/user";
import { createDb, type Db } from "@/src/prisma/db";

// The committed migrations, applied to a database that already holds data, the
// way `prisma db migrate` upgrades production. PGlite stands in for it.

/** The schema before emails, designs and reversals. */
const PREVIOUS =
  "dd5aaa4c44d390ceab3f7d5d1b40cd7f1c67c7a0d1ed8313ba7f4be503f55113";
/** The schema production runs today, before data is kept by user. */
const SINGLE_USER =
  "4fa1ebf9fd1f0d7f4b573ad54b06abb9035596663e9c65ef93a71221a63acfbe";
/** The first of the two multi-user migrations: the one old code survives. */
const EXPAND = "20261229T0600_multi_user_expand";

/** The second one: the schema production runs before keys are typed in the app. */
const BY_USER_SCHEMA = "20261229T0601_multi_user_contract";

/** The schema production runs before the AI provider could be chosen. */
const KEYS_SCHEMA = "20261231T0327_user_secrets";

const ROLLBACK = "docs/multi-user-rollback.sql";

const migrate = (url: string, ...args: string[]) =>
  prisma(url, "db", "migrate", ...args);

const open: { stop(): Promise<void> }[] = [];
afterEach(async () => {
  for (const resource of open.splice(0).reverse()) await resource.stop();
});

async function database(): Promise<TestPostgres> {
  const postgres = await startPostgres();
  open.push(postgres);
  return postgres;
}

function newClient(url: string): Db {
  const db = createDb(url);
  open.push({ stop: () => db.close() });
  return db;
}

/** The client as the code running in production today builds it. */
function oldClient(url: string) {
  const db = postgresClient({
    contract: contractFromJson<OldContract>(oldContractJson),
    url,
  });
  open.push({ stop: () => db.close() });
  return db.orm.public;
}

const business = (placeId: string) => ({
  id: `old-${placeId}`,
  placeId,
  state: "NEW",
  offer: "LANDING",
  category: "bakery",
  zone: "Palermo",
  phone: null,
  siteData: null,
  handoff: false,
  contactedAt: null,
  createdAt: new Date("2026-12-28T12:00:00Z"),
});

const template = (businessId: string, externalId: string) => ({
  id: `msg-${externalId}`,
  businessId,
  direction: "OUT",
  author: "SYSTEM",
  kind: "TEMPLATE",
  body: "hola",
  externalId,
  status: "SENT",
  createdAt: new Date("2026-12-28T12:00:00Z"),
});

/** Rows as the code in production writes them. */
const PRODUCTION_ROWS = `
  INSERT INTO "Business"
    ("id", "placeId", "state", "offer", "category", "zone", "phone", "handoff",
     "contactedAt", "createdAt")
  VALUES
    ('sent', 'p1', 'PAID', 'LANDING', 'bakery', 'Palermo', '+5491100000001', false, now(), now()),
    ('unsure', 'p2', 'NEW', 'LANDING', 'bakery', 'Palermo', '+5491100000002', false, null, now()),
    ('waiting', 'p3', 'NEW', 'LANDING', 'bakery', 'Palermo', '+5491100000003', false, null, now()),
    ('test-run', 'p4', 'CONTACTED', 'LANDING', 'bakery', 'Palermo', '+5491100000004', false, now(), now()),
    ('removed', 'p5', 'REMOVED', 'LANDING', '', '', null, false, null, now()),
    ('unlogged', 'p6', 'CONTACTED', 'LANDING', 'bakery', 'Palermo', '+5491100000006', false, now(), now()),
    ('refused', 'p7', 'UNREACHABLE', 'LANDING', 'bakery', 'Palermo', '+5491100000007', false, null, now());
  INSERT INTO "Message"
    ("id", "businessId", "direction", "author", "kind", "body", "externalId",
     "status", "createdAt", "testSend")
  VALUES
    ('m1', 'sent', 'OUT', 'SYSTEM', 'TEMPLATE', 'hola', 'wamid.1', 'SENT', now(), null),
    ('m2', 'unsure', 'OUT', 'SYSTEM', 'TEMPLATE', 'hola', 'claim:unsure', 'SENDING', now(), null),
    ('m4', 'test-run', 'OUT', 'SYSTEM', 'TEMPLATE', 'hola', 'wamid.4', 'SENT', now(), true),
    ('m7', 'refused', 'OUT', 'SYSTEM', 'TEMPLATE', 'hola', null, 'FAILED', now(), null);
  INSERT INTO "Audit" ("id", "businessId", "score", "findings", "createdAt")
  VALUES ('a1', 'sent', 30, '{lento}', now());
  INSERT INTO "Preview" ("token", "businessId", "data", "createdAt", "expiresAt")
  VALUES ('t1', 'sent', '{}', now(), now() + interval '15 days');
  INSERT INTO "Order"
    ("id", "businessId", "amountArs", "status", "paymentId", "downloadToken",
     "createdAt")
  VALUES ('o1', 'sent', 150000, 'PAID', 'pay-1', 'd1', now());
  INSERT INTO "OptOut" ("phone", "createdAt") VALUES ('+5491100000009', now());
  INSERT INTO "SearchTarget" ("id", "category", "zone", "active")
  VALUES ('s1', 'bakery', 'Palermo', true);
  INSERT INTO "Settings"
    ("id", "paused", "dailyCap", "testRecipient", "priceLandingArs",
     "priceRedesignArs", "followUpEnabled", "templates")
  VALUES (1, false, 7, null, 150000, 220000, true, '{}');
`;

/** A database as production is today. */
async function production(rows = PRODUCTION_ROWS) {
  const postgres = await database();
  await migrate(postgres.url, "--to", SINGLE_USER);
  await postgres.pglite.exec(rows);
  return postgres;
}

async function query<T>({ pglite }: TestPostgres, sql: string): Promise<T[]> {
  return (await pglite.query<T>(sql)).rows;
}

const reservedPhones = async (postgres: TestPostgres) =>
  (
    await query<{ phone: string }>(
      postgres,
      'SELECT "phone" FROM "ContactedPhone" ORDER BY "phone"',
    )
  ).map((row) => row.phone);

/** How the multi-user columns stand. */
const userColumns = (postgres: TestPostgres) =>
  query<{ table_name: string; is_nullable: string; column_default: unknown }>(
    postgres,
    `SELECT table_name, is_nullable, column_default
       FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'userId'
        AND table_name NOT IN ('ContactedPhone', 'UserSecret')
      ORDER BY table_name`,
  );

const BY_USER = [
  "Audit",
  "Business",
  "Message",
  "Order",
  "Preview",
  "SearchTarget",
  "Settings",
];

/** What the code in production does to the database, over and over. */
async function useAsTodaysCode(url: string, placeId: string) {
  const old = oldClient(url);
  const insert = () =>
    old.Business.createAll([business(placeId)], {
      onConflict: "skip",
      conflictOn: ["placeId"],
    });
  expect(await insert()).toHaveLength(1);
  expect(await insert()).toHaveLength(0);
  await old.Business.where({ id: `old-${placeId}` }).updateAll({
    state: "CONTACTED",
    phone: `+549110000${placeId}`,
    contactedAt: new Date("2026-12-28T12:00:00Z"),
  });
  await old.Message.create(template(`old-${placeId}`, `wamid.${placeId}`));
  await old.Audit.create({
    id: `audit-${placeId}`,
    businessId: `old-${placeId}`,
    score: 1,
    findings: [],
    createdAt: new Date(),
  });
  await old.SearchTarget.create({
    id: `target-${placeId}`,
    category: "gym",
    zone: "Lanús",
    active: true,
    lastRunAt: null,
  });
  const settings = {
    id: 1,
    paused: false,
    dailyCap: 5,
    testRecipient: null,
    priceLandingArs: 150_000,
    priceRedesignArs: 220_000,
    followUpEnabled: true,
    templates: {},
  };
  await old.Settings.upsert({ create: settings, update: { dailyCap: 5 } });
  expect(await old.Settings.where({ id: 1 }).first()).toMatchObject({
    dailyCap: 5,
  });
  expect(await old.Business.where({ placeId }).first()).toMatchObject({
    state: "CONTACTED",
  });
}

describe("the multi-user migrations", () => {
  it("keep today's code working after the first one", async () => {
    const postgres = await production();

    await migrate(postgres.url, "--to", EXPAND);

    await useAsTodaysCode(postgres.url, "0010");
    // What it wrote is the owner's, without knowing there are users.
    for (const table of BY_USER) {
      expect(
        await query(postgres, `SELECT DISTINCT "userId" FROM "${table}"`),
      ).toEqual([{ userId: OWNER_USER_ID }]);
    }
  }, 120_000);

  it("give the owner the same data to the new code, before the second one", async () => {
    const postgres = await production();
    await migrate(postgres.url, "--to", EXPAND);
    await useAsTodaysCode(postgres.url, "0010");
    const store = createPrismaStore(newClient(postgres.url), OWNER_USER_ID);

    expect(await store.listBusinesses()).toHaveLength(7);
    expect(await store.listMessages()).toHaveLength(5);
    expect(await store.getAudit("sent")).toMatchObject({ score: 30 });
    expect(await store.listPreviews("sent")).toHaveLength(1);
    expect(await store.getOrder("o1")).toMatchObject({ status: "PAID" });
    expect(await store.listTargets()).toHaveLength(2);
    expect(await store.isOptedOut("+5491100000009")).toBe(true);
    expect(await store.getSettings()).toMatchObject({
      paused: false,
      dailyCap: 5,
      priceLandingArs: 150_000,
      followUpEnabled: true,
    });

    // And can write, with the old unique placeId still in place.
    await store.updateSettings({ dailyCap: 8 });
    expect((await store.getSettings()).dailyCap).toBe(8);
    const fresh = { ...business("p8"), phone: null, state: "NEW" as const };
    const input = { ...fresh, offer: "LANDING" as const, id: undefined };
    delete input.id;
    expect(await store.insertBusiness(input)).not.toBeNull();
    expect(await store.insertBusiness(input)).toBeNull();
    expect(await store.insertBusiness({ ...input, placeId: "p1" })).toBeNull();
    // Today's code can still be put back: it reads what the new one wrote.
    const old = oldClient(postgres.url);
    expect(await old.Settings.where({ id: 1 }).first()).toMatchObject({
      dailyCap: 8,
    });
    expect(await old.Business.where({ placeId: "p8" }).first()).not.toBeNull();
  }, 120_000);

  // Before the deploy, the second one would break the code that is running.
  it("refuse the second one until the new code has signed the owner in", async () => {
    const postgres = await production();

    // Both at once, as a bare `db migrate` would.
    await expect(migrate(postgres.url)).rejects.toThrow(/signed in/);
    // Nothing of either was left applied.
    expect(await userColumns(postgres)).toEqual([]);
    await useAsTodaysCode(postgres.url, "0010");

    await migrate(postgres.url, "--to", EXPAND);
    await expect(migrate(postgres.url)).rejects.toThrow(/signed in/);
    await useAsTodaysCode(postgres.url, "0011");
  }, 120_000);

  it("then require the user everywhere, without losing anything", async () => {
    const postgres = await production();
    await migrate(postgres.url, "--to", EXPAND);
    // Sent by the old code after the first backfill.
    await useAsTodaysCode(postgres.url, "0010");
    const db = newClient(postgres.url);
    await linkOwner(db, "user_owner");

    await migrate(postgres.url);

    expect(await userColumns(postgres)).toEqual(
      BY_USER.map((table_name) => ({
        table_name,
        is_nullable: "NO",
        column_default: null,
      })),
    );
    expect(await reservedPhones(postgres)).toEqual([
      "+5491100000001",
      "+5491100000002",
      "+5491100000006",
      "+5491100000010",
    ]);
    expect(await query(postgres, 'SELECT * FROM "User"')).toMatchObject([
      { id: OWNER_USER_ID, role: "ADMIN", clerkUserId: "user_owner" },
    ]);
    const counts = await query(
      postgres,
      `SELECT (SELECT count(*)::int FROM "Business") AS businesses,
              (SELECT count(*)::int FROM "Message") AS messages,
              (SELECT count(*)::int FROM "Audit") AS audits,
              (SELECT count(*)::int FROM "Order") AS orders,
              (SELECT count(*)::int FROM "Settings") AS settings`,
    );
    expect(counts).toEqual([
      { businesses: 8, messages: 5, audits: 2, orders: 1, settings: 1 },
    ]);

    const store = createPrismaStore(db, OWNER_USER_ID);
    expect(await store.listBusinesses()).toHaveLength(7);
    await store.updateSettings({ dailyCap: 9 });
    expect(await store.getSettings()).toMatchObject({
      dailyCap: 9,
      priceRedesignArs: 220_000,
    });
    // The same place can now belong to another user, with their own settings.
    const guest = createPrismaStore(db, "guest");
    const input = { ...business("p1"), id: undefined };
    delete input.id;
    expect(
      await guest.insertBusiness({
        ...input,
        state: "NEW",
        offer: "LANDING",
      }),
    ).not.toBeNull();
    await guest.updateSettings({ dailyCap: 2 });
    expect((await store.getSettings()).dailyCap).toBe(9);
  }, 120_000);

  it("can be undone by hand, and applied again", async () => {
    const postgres = await production();
    await migrate(postgres.url, "--to", EXPAND);
    const db = newClient(postgres.url);
    await linkOwner(db, "user_owner");
    await migrate(postgres.url);

    await postgres.pglite.exec(readFileSync(ROLLBACK, "utf8"));

    await useAsTodaysCode(postgres.url, "0010");
    const store = createPrismaStore(db, OWNER_USER_ID);
    expect((await store.getSettings()).dailyCap).toBe(5);
    expect(await store.listBusinesses()).toHaveLength(7);
    // The guard is armed again: the old code is the one running now.
    await expect(migrate(postgres.url)).rejects.toThrow(/signed in/);
    await linkOwner(db, "user_owner");
    await migrate(postgres.url);
    expect((await userColumns(postgres))[0].is_nullable).toBe("NO");
    expect(await reservedPhones(postgres)).toContain("+5491100000010");
    expect((await store.getSettings()).dailyCap).toBe(5);
  }, 120_000);

  // The old code would show one user's data to another.
  it("cannot be undone once there is a second user", async () => {
    const postgres = await production();
    await migrate(postgres.url, "--to", EXPAND);
    const db = newClient(postgres.url);
    await linkOwner(db, "user_owner");
    await migrate(postgres.url);
    await createPrismaStore(db, "guest").updateSettings({ dailyCap: 2 });
    const before = await userColumns(postgres);

    await expect(
      postgres.pglite.exec(readFileSync(ROLLBACK, "utf8")),
    ).rejects.toThrow(/another user/);

    await postgres.pglite.exec("ROLLBACK");
    expect(await userColumns(postgres)).toEqual(before);
  }, 120_000);

  it("leave a database without a settings row usable", async () => {
    const postgres = await production(
      PRODUCTION_ROWS.slice(
        0,
        PRODUCTION_ROWS.indexOf('INSERT INTO "Settings"'),
      ),
    );
    await migrate(postgres.url, "--to", EXPAND);

    const store = createPrismaStore(newClient(postgres.url), OWNER_USER_ID);
    await store.updateSettings({ dailyCap: 4 });
    expect((await store.getSettings()).dailyCap).toBe(4);
    await useAsTodaysCode(postgres.url, "0010");
    expect((await store.getSettings()).dailyCap).toBe(5);
  }, 120_000);

  it("run through on an empty database", async () => {
    const postgres = await database();

    await migrate(postgres.url);

    const store = createPrismaStore(newClient(postgres.url), OWNER_USER_ID);
    await store.updateSettings({ dailyCap: 4 });
    expect((await store.getSettings()).dailyCap).toBe(4);
  }, 120_000);
});

describe("the migration for keys typed in the app", () => {
  /** Production after phase 1, with data. */
  async function byUser() {
    const postgres = await production();
    await migrate(postgres.url, "--to", EXPAND);
    await linkOwner(newClient(postgres.url), "user_owner");
    await migrate(postgres.url, "--to", BY_USER_SCHEMA);
    return postgres;
  }

  /** The client as the code running before this change builds it. */
  function beforeKeys(url: string) {
    const db = postgresClient({
      contract: contractFromJson<ByUserContract>(byUserContractJson),
      url,
    });
    open.push({ stop: () => db.close() });
    return db.orm.public;
  }

  it("lets the new code run before it, without a place for keys", async () => {
    const postgres = await byUser();
    const db = newClient(postgres.url);

    expect(await createPrismaSecretStore(db, OWNER_USER_ID).list()).toBeNull();
    const store = createPrismaStore(db, OWNER_USER_ID);
    expect(await store.listBusinesses()).toHaveLength(6);
    expect((await store.getSettings()).dailyCap).toBe(7);
  }, 120_000);

  it("only adds a table, which the code before it ignores", async () => {
    const postgres = await byUser();
    const old = beforeKeys(postgres.url);
    const before = await old.Business.where({ userId: OWNER_USER_ID }).all();

    await migrate(postgres.url);

    expect(await old.Business.where({ userId: OWNER_USER_ID }).all()).toEqual(
      before,
    );
    expect(
      await old.Settings.where({ userId: OWNER_USER_ID }).first(),
    ).toMatchObject({ dailyCap: 7 });
    const secrets = createPrismaSecretStore(
      newClient(postgres.url),
      OWNER_USER_ID,
    );
    expect(await secrets.list()).toEqual([]);
    await secrets.put({ name: "A", value: "sealed", keyVersion: 1 });
    expect(await secrets.list()).toHaveLength(1);
    // The database is what the contract says.
    await prisma(postgres.url, "db", "verify");
  }, 120_000);
});

describe("the migration for the AI provider and the setup", () => {
  async function withKeys() {
    const postgres = await production();
    await migrate(postgres.url, "--to", EXPAND);
    await linkOwner(newClient(postgres.url), "user_owner");
    await migrate(postgres.url, "--to", KEYS_SCHEMA);
    return postgres;
  }

  /** The client as the code running before this change builds it. */
  function beforeProvider(url: string) {
    const db = postgresClient({
      contract: contractFromJson<KeysContract>(keysContractJson),
      url,
    });
    open.push({ stop: () => db.close() });
    return db.orm.public;
  }

  it("lets the new code run before it, with nowhere to keep the choice", async () => {
    const postgres = await withKeys();
    const store = createPrismaStore(newClient(postgres.url), OWNER_USER_ID);

    expect(await store.getSettings()).toMatchObject({
      dailyCap: 7,
      aiProvider: "anthropic",
    });
    expect(await store.updateSettings({ dailyCap: 6 })).toMatchObject({
      dailyCap: 6,
      aiProvider: "anthropic",
    });
    await expect(
      store.updateSettings({ aiProvider: "openai" }),
    ).rejects.toThrow(/aiProvider/);

    // Someone without a settings row yet reads the defaults.
    const other = createPrismaStore(newClient(postgres.url), "guest");
    expect((await other.getSettings()).aiProvider).toBe("anthropic");
  }, 120_000);

  it("only adds columns, which the code before it never needs", async () => {
    const postgres = await withKeys();
    const old = beforeProvider(postgres.url);
    const settings = () =>
      old.Settings.where({ userId: OWNER_USER_ID }).first();
    const before = await settings();

    await migrate(postgres.url);

    expect(await settings()).toEqual(before);
    // It can still update its row, and insert one.
    await old.Settings.where({ userId: OWNER_USER_ID }).updateAll({
      dailyCap: 9,
    });
    await old.Settings.create({
      userId: "guest",
      paused: true,
      dailyCap: 3,
      testRecipient: null,
      priceLandingArs: null,
      priceRedesignArs: null,
      followUpEnabled: false,
      templates: {},
    });
    await prisma(postgres.url, "db", "verify");
  }, 120_000);

  it("gives the settings there were the default provider", async () => {
    const postgres = await withKeys();
    await migrate(postgres.url);
    const store = createPrismaStore(newClient(postgres.url), OWNER_USER_ID);

    expect(await store.getSettings()).toMatchObject({
      dailyCap: 7,
      aiProvider: "anthropic",
    });
    await store.updateSettings({ aiProvider: "openai" });
    expect(await store.getSettings()).toMatchObject({
      dailyCap: 7,
      aiProvider: "openai",
    });
  }, 120_000);
});

describe("the migration for Zoe's message and reply style", () => {
  /** The schema production runs before they could be set. */
  const PROVIDER_SCHEMA = "20261231T1006_ai_provider";

  async function withProvider() {
    const postgres = await production();
    await migrate(postgres.url, "--to", EXPAND);
    await linkOwner(newClient(postgres.url), "user_owner");
    await migrate(postgres.url, "--to", PROVIDER_SCHEMA);
    return postgres;
  }

  it("lets the new code run before it, keeping the chosen provider", async () => {
    const postgres = await withProvider();
    const store = createPrismaStore(newClient(postgres.url), OWNER_USER_ID);

    await store.updateSettings({ aiProvider: "openai" });
    expect(await store.getSettings()).toMatchObject({
      dailyCap: 7,
      aiProvider: "openai",
      quoteMessage: null,
      replyStyle: "balanced",
    });
    await expect(
      store.updateSettings({ replyStyle: "direct" }),
    ).rejects.toThrow(/replyStyle/);
  }, 120_000);

  it("keeps both once applied", async () => {
    const postgres = await withProvider();
    await migrate(postgres.url);
    const store = createPrismaStore(newClient(postgres.url), OWNER_USER_ID);
    const chosen = { quoteMessage: "Aparte.", replyStyle: "chatty" as const };

    await store.updateSettings(chosen);
    expect(await store.getSettings()).toMatchObject(chosen);
    await prisma(postgres.url, "db", "verify");
  }, 120_000);
});

describe("the migration for the location of a target", () => {
  /** The schema production runs before a target could have one. */
  const MESSAGES_SCHEMA = "20270101T2221_zoe_message_and_style";

  async function withoutLocations() {
    const postgres = await production();
    await migrate(postgres.url, "--to", EXPAND);
    await linkOwner(newClient(postgres.url), "user_owner");
    await migrate(postgres.url, "--to", MESSAGES_SCHEMA);
    return postgres;
  }

  it("lets the new code run before it, with nowhere to keep one", async () => {
    const postgres = await withoutLocations();
    const store = createPrismaStore(newClient(postgres.url), OWNER_USER_ID);
    const none = { zonePlaceId: null, radiusKm: null };

    expect(await store.listTargets()).toMatchObject([{ id: "s1", ...none }]);
    expect(await store.getTarget("s1")).toMatchObject(none);
    expect(await store.updateTarget("s1", { active: false })).toMatchObject({
      active: false,
      ...none,
    });
    const added = await store.insertTarget({ category: "a", zone: "b" });
    expect(added).toMatchObject({ zone: "b", ...none });
    await expect(
      store.insertTarget({ category: "a", zone: "b", zonePlaceId: "z" }),
    ).rejects.toThrow(/zonePlaceId/);
  }, 120_000);

  it("keeps the targets there were, and the location of new ones", async () => {
    const postgres = await withoutLocations();
    await migrate(postgres.url);
    const store = createPrismaStore(newClient(postgres.url), OWNER_USER_ID);

    await store.insertTarget({
      category: "a",
      zone: "b",
      zonePlaceId: "z",
      radiusKm: 2,
    });
    expect(await store.listTargets()).toMatchObject([
      { id: "s1", zonePlaceId: null, radiusKm: null },
      { zonePlaceId: "z", radiusKm: 2 },
    ]);
    await prisma(postgres.url, "db", "verify");
  }, 120_000);
});

describe("the earlier migrations", () => {
  it("upgrade a database with data without losing or inventing any", async () => {
    const postgres = await database();
    await migrate(postgres.url, "--to", PREVIOUS);
    // Rows as the previous version wrote them.
    await postgres.pglite.exec(`
      INSERT INTO "Business"
        ("id", "placeId", "state", "offer", "category", "zone", "handoff", "createdAt")
      VALUES ('b1', 'p1', 'PAID', 'LANDING', 'bakery', 'Palermo', false, now());
      INSERT INTO "Order"
        ("id", "businessId", "amountArs", "status", "downloadToken", "createdAt")
      VALUES ('o1', 'b1', 150000, 'PAID', 'd1', now());
    `);

    await migrate(postgres.url, "--to", EXPAND);
    const db = newClient(postgres.url);
    await linkOwner(db, "user_owner");
    await migrate(postgres.url);

    const store = createPrismaStore(db, OWNER_USER_ID);
    const found = await store.getBusiness("b1");
    expect(found).toMatchObject({ state: "PAID" });
    expect(found).not.toHaveProperty("design");
    expect(found).not.toHaveProperty("payerEmail");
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

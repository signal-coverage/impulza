import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPrismaStore } from "@/src/adapters/prisma/store";
import {
  prisma,
  startPostgres,
  truncate,
  type TestPostgres,
} from "@/src/adapters/prisma/testDatabase";
import type { Store } from "@/src/ports/store";
import { createDb, type Db } from "@/src/prisma/db";

// Two users on one database: nothing one of them does may read or write what
// belongs to the other.

let postgres: TestPostgres;
let db: Db;
let mine: Store;
let theirs: Store;

beforeAll(async () => {
  postgres = await startPostgres();
  await prisma(postgres.url, "db", "init");
  db = createDb(postgres.url);
  mine = createPrismaStore(db, "alice");
  theirs = createPrismaStore(db, "bob");
}, 120_000);

afterAll(async () => {
  await db?.close();
  await postgres?.stop();
});

const at = (iso: string) => new Date(iso);
const PHONE = "+5491123456789";

const business = (placeId: string) => ({
  placeId,
  state: "NEW" as const,
  offer: "LANDING" as const,
  category: "bakery",
  zone: "Palermo",
  phone: PHONE,
  siteData: null,
  handoff: false,
  contactedAt: null,
  createdAt: at("2026-12-27T12:00:00Z"),
});

const message = (businessId: string, externalId: string | null) => ({
  businessId,
  direction: "OUT" as const,
  author: "SYSTEM" as const,
  kind: "TEXT" as const,
  body: "hola",
  externalId,
  status: "SENT" as const,
  createdAt: at("2026-12-27T12:00:00Z"),
});

/** A first message, which reserves the number. */
const firstMessage = (businessId: string) => ({
  ...message(businessId, null),
  kind: "TEMPLATE" as const,
  purpose: "FIRST" as const,
  status: "SENDING" as const,
});

const order = (businessId: string, downloadToken: string) => ({
  businessId,
  amountArs: 1000,
  status: "PENDING" as const,
  preferenceId: null,
  paymentId: null,
  paymentUrl: null,
  downloadToken,
  createdAt: at("2026-12-27T12:00:00Z"),
});

const preview = (token: string, businessId: string) => ({
  token,
  businessId,
  data: {} as never,
  createdAt: at("2026-12-27T12:00:00Z"),
  expiresAt: at("2027-01-11T12:00:00Z"),
});

/** One record of every kind, belonging to `mine`. */
async function seed() {
  const { id } = (await mine.insertBusiness(business("p1")))!;
  await mine.updateBusiness(id, { payerEmail: "ana@example.com" });
  await mine.saveAudit({
    businessId: id,
    score: 30,
    findings: ["lento"],
    createdAt: at("2026-12-27T12:00:00Z"),
  });
  const sent = (await mine.insertMessage(message(id, "wamid.1")))!;
  await mine.insertPreview(preview("t1", id));
  const sale = await mine.insertOrder(order(id, "d1"));
  await mine.updateOrder(sale.id, { paymentUrl: "https://pay.example.com/1" });
  const target = await mine.insertTarget({
    category: "bakery",
    zone: "Palermo",
  });
  await mine.updateSettings({ paused: false, dailyCap: 7 });
  return {
    businessId: id,
    messageId: sent.id,
    orderId: sale.id,
    targetId: target.id,
  };
}

/** Everything `mine` can see. */
const snapshot = async (businessId: string) => ({
  businesses: await mine.listBusinesses(),
  audit: await mine.getAudit(businessId),
  messages: await mine.listMessages(),
  previews: await mine.listPreviews(businessId),
  orders: await mine.listOrders(),
  targets: await mine.listTargets(),
  settings: await mine.getSettings(),
});

let ids: Awaited<ReturnType<typeof seed>>;

beforeEach(async () => {
  await truncate(postgres.pglite);
  ids = await seed();
});

/** The methods the tests below cover: a new one must be added with its test. */
const COVERED = new Set<keyof Store>();
function covers(...methods: (keyof Store)[]): void {
  for (const method of methods) COVERED.add(method);
}

describe("businesses of another user", () => {
  covers(
    "insertBusiness",
    "getBusiness",
    "findBusinessByPlaceId",
    "findBusinessByPhone",
    "listBusinesses",
    "updateBusiness",
    "eraseBusinessData",
    "removeBusiness",
  );

  it("cannot be read", async () => {
    expect(await theirs.getBusiness(ids.businessId)).toBeNull();
    expect(await theirs.findBusinessByPlaceId("p1")).toBeNull();
    expect(await theirs.findBusinessByPhone(PHONE)).toBeNull();
    expect(await theirs.listBusinesses()).toEqual([]);
    expect(await theirs.listBusinesses({ state: "NEW" })).toEqual([]);
  });

  it("cannot be changed, erased or removed", async () => {
    const before = await snapshot(ids.businessId);
    await expect(
      theirs.updateBusiness(ids.businessId, { handoff: true }),
    ).rejects.toThrow();
    await expect(theirs.updateBusiness(ids.businessId, {})).rejects.toThrow();
    await theirs.eraseBusinessData(ids.businessId);
    await theirs.removeBusiness(ids.businessId);
    expect(await snapshot(ids.businessId)).toEqual(before);
  });

  it("do not keep the same place from being theirs too", async () => {
    const own = await theirs.insertBusiness(business("p1"));
    expect(own).not.toBeNull();
    expect(await theirs.insertBusiness(business("p1"))).toBeNull();
    expect((await theirs.listBusinesses()).map((b) => b.id)).toEqual([own!.id]);
    expect((await mine.findBusinessByPlaceId("p1"))?.id).toBe(ids.businessId);
    expect((await mine.findBusinessByPhone(PHONE))?.id).toBe(ids.businessId);
    expect(await mine.listBusinesses()).toHaveLength(1);
  });

  it("are not exposed through the records returned", async () => {
    expect(await mine.getBusiness(ids.businessId)).not.toHaveProperty("userId");
    expect(await mine.getAudit(ids.businessId)).not.toHaveProperty("userId");
    expect(await mine.getMessage(ids.messageId)).not.toHaveProperty("userId");
    expect(await mine.getPreview("t1")).not.toHaveProperty("userId");
    expect(await mine.getOrder(ids.orderId)).not.toHaveProperty("userId");
    expect((await mine.listTargets())[0]).not.toHaveProperty("userId");
    expect(await mine.getSettings()).not.toHaveProperty("userId");
  });
});

describe("audits, messages and previews of another user", () => {
  covers(
    "saveAudit",
    "getAudit",
    "insertMessage",
    "getMessage",
    "findMessageByExternalId",
    "listMessages",
    "updateMessage",
    "insertPreview",
    "getPreview",
    "listPreviews",
  );

  it("cannot be read", async () => {
    expect(await theirs.getAudit(ids.businessId)).toBeNull();
    expect(await theirs.getMessage(ids.messageId)).toBeNull();
    expect(await theirs.findMessageByExternalId("wamid.1")).toBeNull();
    expect(await theirs.listMessages()).toEqual([]);
    expect(
      await theirs.listMessages({
        businessId: ids.businessId,
        direction: "OUT",
        kind: "TEXT",
        since: at("2026-12-01T00:00:00Z"),
      }),
    ).toEqual([]);
    expect(await theirs.getPreview("t1")).toBeNull();
    expect(await theirs.listPreviews(ids.businessId)).toEqual([]);
  });

  it("cannot be changed, and writes on their ids stay apart", async () => {
    const before = await snapshot(ids.businessId);
    await expect(
      theirs.updateMessage(ids.messageId, { status: "FAILED" }),
    ).rejects.toThrow();
    await expect(theirs.updateMessage(ids.messageId, {})).rejects.toThrow();

    await theirs.saveAudit({
      businessId: ids.businessId,
      score: 99,
      findings: [],
      createdAt: at("2026-12-28T12:00:00Z"),
    });
    await theirs.insertMessage(message(ids.businessId, "wamid.2"));
    await theirs.insertPreview(preview("t2", ids.businessId));

    expect(await snapshot(ids.businessId)).toEqual(before);
    expect((await theirs.listMessages()).map((m) => m.externalId)).toEqual([
      "wamid.2",
    ]);
  });

  // The ids WhatsApp gives are unique everywhere, so this is not per user.
  it("cannot take an external id another user's message holds", async () => {
    expect(
      await theirs.insertMessage(message(ids.businessId, "wamid.1")),
    ).toBeNull();
    expect(await mine.listMessages()).toHaveLength(1);
  });

  it("cannot take over a preview token", async () => {
    await expect(
      theirs.insertPreview(preview("t1", ids.businessId)),
    ).rejects.toThrow();
    expect((await mine.getPreview("t1"))?.businessId).toBe(ids.businessId);
  });
});

describe("orders of another user", () => {
  covers(
    "insertOrder",
    "getOrder",
    "findOrderByDownloadToken",
    "findOrderByPaymentId",
    "listOrders",
    "updateOrder",
    "markOrderPaid",
    "recordReversal",
  );

  const reversal = {
    kind: "REFUNDED" as const,
    amountArs: 1000,
    at: at("2026-12-29T12:00:00Z"),
  };

  it("cannot be read", async () => {
    await mine.markOrderPaid(ids.orderId, "pay-1");
    expect(await theirs.getOrder(ids.orderId)).toBeNull();
    expect(await theirs.findOrderByDownloadToken("d1")).toBeNull();
    expect(await theirs.findOrderByPaymentId("pay-1")).toBeNull();
    expect(await theirs.listOrders()).toEqual([]);
    expect(
      await theirs.listOrders({ businessId: ids.businessId, status: "PAID" }),
    ).toEqual([]);
  });

  it("cannot be changed, paid or reversed", async () => {
    const before = await snapshot(ids.businessId);
    await expect(
      theirs.updateOrder(ids.orderId, { paymentUrl: null }),
    ).rejects.toThrow();
    await expect(theirs.updateOrder(ids.orderId, {})).rejects.toThrow();
    expect(await theirs.markOrderPaid(ids.orderId, "pay-9")).toBeNull();
    expect(await theirs.recordReversal(ids.orderId, reversal)).toBeNull();
    expect(await snapshot(ids.businessId)).toEqual(before);
  });

  it("stay theirs when another user inserts on the same business id", async () => {
    await theirs.insertOrder(order(ids.businessId, "d2"));
    expect(await mine.listOrders()).toHaveLength(1);
    expect(await theirs.listOrders()).toHaveLength(1);
  });

  it("cannot reverse an order whose reversal is weaker or smaller", async () => {
    await mine.markOrderPaid(ids.orderId, "pay-1");
    await mine.recordReversal(ids.orderId, {
      ...reversal,
      kind: "PARTIAL_REFUND",
      amountArs: 100,
    });
    const before = await snapshot(ids.businessId);
    // A stronger kind, and a larger amount of the same kind.
    expect(await theirs.recordReversal(ids.orderId, reversal)).toBeNull();
    expect(
      await theirs.recordReversal(ids.orderId, {
        ...reversal,
        kind: "PARTIAL_REFUND",
        amountArs: 500,
      }),
    ).toBeNull();
    expect(await snapshot(ids.businessId)).toEqual(before);
  });
});

describe("search targets and settings of another user", () => {
  covers(
    "insertTarget",
    "getTarget",
    "listTargets",
    "updateTarget",
    "removeTarget",
    "getSettings",
    "updateSettings",
  );

  it("cannot be read, changed or removed", async () => {
    const before = await snapshot(ids.businessId);
    expect(await theirs.getTarget(ids.targetId)).toBeNull();
    expect(await theirs.listTargets()).toEqual([]);
    await expect(
      theirs.updateTarget(ids.targetId, { active: false }),
    ).rejects.toThrow();
    await expect(theirs.updateTarget(ids.targetId, {})).rejects.toThrow();
    await theirs.removeTarget(ids.targetId);
    await theirs.insertTarget({ category: "gym", zone: "Lanús" });
    expect(await snapshot(ids.businessId)).toEqual(before);
    expect(await theirs.listTargets()).toHaveLength(1);
  });

  it("start from the defaults and are saved apart", async () => {
    expect(await theirs.getSettings()).toMatchObject({
      paused: true,
      dailyCap: 10,
    });
    await theirs.updateSettings({ dailyCap: 3 });
    await theirs.updateSettings({ testRecipient: "+5491100000000" });
    expect(await mine.getSettings()).toMatchObject({
      paused: false,
      dailyCap: 7,
      testRecipient: null,
    });
    expect(await theirs.getSettings()).toMatchObject({
      paused: true,
      dailyCap: 3,
    });
  });
});

describe("shared between users", () => {
  covers("addOptOut", "isOptedOut");

  it("applies an opt-out to everyone", async () => {
    await mine.addOptOut({ phone: PHONE, createdAt: new Date() });
    expect(await theirs.isOptedOut(PHONE)).toBe(true);
  });

  const reserved = async () =>
    (
      await postgres.pglite.query<{ phone: string; userId: string }>(
        'SELECT "phone", "userId" FROM "ContactedPhone"',
      )
    ).rows;

  it("lets only one user send a number its first message", async () => {
    const own = (await theirs.insertBusiness(business("p9")))!;
    expect(await mine.insertMessage(firstMessage(ids.businessId))).toBeTruthy();
    expect(await theirs.insertMessage(firstMessage(own.id))).toBeNull();
    expect(await theirs.listMessages()).toEqual([]);
    expect(await reserved()).toEqual([{ phone: PHONE, userId: "alice" }]);
    // The same user may try again, say after a failed send.
    expect(await mine.insertMessage(firstMessage(ids.businessId))).toBeTruthy();
  });

  it("decides a race for one number once", async () => {
    const own = (await theirs.insertBusiness(business("p9")))!;
    const claimed = await Promise.all([
      mine.insertMessage(firstMessage(ids.businessId)),
      theirs.insertMessage(firstMessage(own.id)),
    ]);
    expect(claimed.filter(Boolean)).toHaveLength(1);
  });

  it("reserves nothing for test sends or later messages", async () => {
    await mine.insertMessage({ ...firstMessage(ids.businessId), test: true });
    await mine.insertMessage({
      ...firstMessage(ids.businessId),
      purpose: "FOLLOW_UP",
    });
    await mine.insertMessage(message(ids.businessId, null));
    expect(await reserved()).toEqual([]);
  });

  it("reserves for a template from before there were purposes", async () => {
    const legacy = {
      ...message(ids.businessId, null),
      kind: "TEMPLATE" as const,
    };
    await mine.insertMessage(legacy);
    expect(await reserved()).toEqual([{ phone: PHONE, userId: "alice" }]);
  });

  it("forgets the number of a deleted business, which stays opted out", async () => {
    await mine.insertMessage(firstMessage(ids.businessId));
    await mine.addOptOut({ phone: PHONE, createdAt: new Date() });
    await theirs.removeBusiness(ids.businessId);
    expect(await reserved()).toHaveLength(1);
    await mine.removeBusiness(ids.businessId);
    expect(await reserved()).toEqual([]);
    expect(await theirs.isOptedOut(PHONE)).toBe(true);
  });

  it("keeps the number reserved while it could still be written to", async () => {
    await mine.insertMessage(firstMessage(ids.businessId));
    await mine.removeBusiness(ids.businessId);
    expect(await reserved()).toHaveLength(1);
  });
});

describe("coverage", () => {
  it("tests every method of the store", () => {
    expect([...COVERED].sort()).toEqual(Object.keys(mine).sort());
  });
});

import { isInbound, removedPlaceId } from "@/src/domain/inbound";
import { replyStyleOf } from "@/src/domain/replyStyle";
import { optionalFilters } from "@prisma/orm-postgres/orm-client";
import { hasSqlState } from "@/src/adapters/prisma/sqlState";
import { aiProviderOf } from "@/src/domain/aiProvider";
import type { DesignId } from "@/src/domain/design";
import { purposeOf } from "@/src/domain/recontact";
import { REVERSAL_KINDS } from "@/src/domain/reversal";
import type {
  Business,
  Message,
  Order,
  Preview,
  ReversalKind,
  SearchTarget,
  Settings,
  TemplatePurpose,
} from "@/src/domain/types";
import {
  DEFAULT_SETTINGS,
  type NewMessage,
  type Store,
} from "@/src/ports/store";
import type { Db } from "@/src/prisma/db";

const UNIQUE_VIOLATION = "23505";
/** The state of the row a removed business leaves to keep its placeId. */
const REMOVED = "REMOVED";

/** Keys set to undefined mean "leave as it is". */
function defined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

function found<T>(row: T | null | undefined, id: string): T {
  if (!row) throw new Error(`Record ${id} not found`);
  return row;
}

// Rows carry `seq`, `userId` (and nullable columns) the domain types do not
// have.

function omit<T extends object, K extends keyof T>(
  row: T,
  ...keys: K[]
): Omit<T, K> {
  const copy = { ...row };
  for (const key of keys) delete copy[key];
  return copy;
}

/** What every row has besides its record. */
interface Owned {
  seq: number;
  userId: string;
}

type Json = Record<string, never>;

interface BusinessRow
  extends
    Omit<Business, "state" | "offer" | "siteData" | "design" | "payerEmail">,
    Owned {
  state: string;
  offer: string;
  siteData: unknown;
  design: string | null;
  payerEmail: string | null;
}

function toBusiness({ design, payerEmail, ...row }: BusinessRow): Business {
  return {
    ...(omit(row, "seq", "userId") as Business),
    ...(design === null ? {} : { design: design as DesignId }),
    ...(payerEmail === null ? {} : { payerEmail }),
  };
}

interface MessageRow
  extends
    Omit<
      Message,
      | "direction"
      | "author"
      | "kind"
      | "status"
      | "mediaId"
      | "purpose"
      | "test"
    >,
    Owned {
  direction: string;
  author: string;
  kind: string;
  status: string;
  mediaId: string | null;
  purpose: string | null;
  testSend: boolean | null;
}

function toMessage({
  mediaId,
  purpose,
  testSend,
  ...row
}: MessageRow): Message {
  return {
    ...(omit(row, "seq", "userId") as Message),
    ...(mediaId === null ? {} : { mediaId }),
    ...(purpose === null ? {} : { purpose: purpose as TemplatePurpose }),
    ...(testSend ? { test: true } : {}),
  };
}

interface OrderRow extends Omit<Order, "status" | "reversal">, Owned {
  status: string;
  reversal: string | null;
  reversedArs: number | null;
  reversedAt: Date | null;
}

function toOrder({
  reversal,
  reversedArs,
  reversedAt,
  ...row
}: OrderRow): Order {
  return {
    ...(omit(row, "seq", "userId") as Order),
    ...(reversal === null
      ? {}
      : {
          reversal: {
            kind: reversal as ReversalKind,
            amountArs: reversedArs!,
            at: reversedAt!,
          },
        }),
  };
}

function toPreview(
  row: Omit<Preview, "data"> & Owned & { data: unknown },
): Preview {
  return omit(row, "seq", "userId") as Preview;
}

function toTarget(row: SearchTarget & Owned): SearchTarget {
  return omit(row, "seq", "userId");
}

const UNDEFINED_COLUMN = "42703";

/** The columns of Settings before the migration that added the AI provider. */
const BEFORE_PROVIDER = [
  "userId",
  "paused",
  "dailyCap",
  "testRecipient",
  "priceLandingArs",
  "priceRedesignArs",
  "followUpEnabled",
  "templates",
] as const;

/** And before the one that added Zoe's message and style. */
const BEFORE_MESSAGES = [...BEFORE_PROVIDER, "aiProvider"] as const;

/** What such rows cannot say. */
const NO_MESSAGES = { quoteMessage: null, replyStyle: null } as const;
const NO_PROVIDER = { ...NO_MESSAGES, aiProvider: null } as const;

/** The columns of SearchTarget before a target could have a location. */
const BEFORE_LOCATION = [
  "id",
  "seq",
  "category",
  "zone",
  "active",
  "lastRunAt",
  "userId",
] as const;

const NO_LOCATION = { zonePlaceId: null, radiusKm: null } as const;

/** Runs `query`, or `earlier` where the columns it names are not there yet. */
async function untilMigrated<T>(
  query: () => Promise<T>,
  earlier: () => Promise<T>,
): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (!hasSqlState(error, UNDEFINED_COLUMN)) throw error;
    return earlier();
  }
}

interface SettingsRow extends Omit<
  Settings,
  "followUpEnabled" | "templates" | "aiProvider" | "replyStyle"
> {
  userId: string;
  followUpEnabled: boolean | null;
  templates: unknown;
  aiProvider: string | null;
  replyStyle: string | null;
}

function toSettings(row: SettingsRow): Settings {
  return {
    ...omit(row, "userId"),
    followUpEnabled: row.followUpEnabled ?? false,
    templates: (row.templates ?? {}) as Settings["templates"],
    aiProvider: aiProviderOf(row.aiProvider),
    replyStyle: replyStyleOf(row.replyStyle),
  };
}

/** The templates are JSON to the database. */
const toRow = <T extends Partial<Settings>>({ templates, ...rest }: T) => ({
  ...rest,
  ...(templates === undefined
    ? {}
    : { templates: templates as unknown as Json }),
});

/**
 * The Store of one user on PostgreSQL: it reads and writes only their rows,
 * apart from the two records all users share, opt-outs and contacted numbers.
 * Uniqueness and payment races are left to the database.
 */
export function createPrismaStore(db: Db, userId: string): Store {
  const { public: tables } = db.orm;
  const { OptOut, ContactedPhone } = tables;
  // Every query starts from these: an unfiltered table is another user's data.
  // Inserts go to the table and stamp `userId` last, over anything passed in.
  const Business = tables.Business.where({ userId });
  const Audit = tables.Audit.where({ userId });
  const Message = tables.Message.where({ userId });
  const Preview = tables.Preview.where({ userId });
  const Order = tables.Order.where({ userId });
  const SearchTarget = tables.SearchTarget.where({ userId });
  const Settings = tables.Settings.where({ userId });

  /** Businesses that were not removed. */
  const present = () => Business.where((b) => b.state.neq(REMOVED));

  /**
   * Takes the business's number for this user, for a first message to it.
   * False when another user already has it: a number gets one first message.
   */
  async function reservePhone(businessId: string): Promise<boolean> {
    const phone = (await present().where({ id: businessId }).first())?.phone;
    if (!phone) return true;
    // The primary key decides between two users asking at once.
    await ContactedPhone.createAll([{ phone, userId }], {
      onConflict: "skip",
      conflictOn: ["phone"],
    });
    return (await ContactedPhone.where({ phone }).first())?.userId === userId;
  }

  /** A first message to the business itself, not to the test recipient. */
  const opensContact = (message: NewMessage) =>
    message.direction === "OUT" &&
    message.kind === "TEMPLATE" &&
    purposeOf(message as Message) === "FIRST" &&
    !message.test;
  const getBusiness = async (id: string) => {
    const row = await present().where({ id }).first();
    return row && toBusiness(row);
  };
  const getMessage = async (id: string) => {
    const row = await Message.where({ id }).first();
    return row && toMessage(row);
  };
  const getOrder = async (id: string) => {
    const row = await Order.where({ id }).first();
    return row && toOrder(row);
  };
  const getTarget = (id: string) =>
    untilMigrated(
      async () => {
        const row = await SearchTarget.where({ id }).first();
        return row && toTarget(row);
      },
      async () => {
        const row = await SearchTarget.where({ id })
          .select(...BEFORE_LOCATION)
          .first();
        return row && toTarget({ ...row, ...NO_LOCATION });
      },
    );

  return {
    async insertBusiness(input) {
      try {
        const [row] = await tables.Business.createAll(
          [
            {
              ...input,
              id: crypto.randomUUID(),
              siteData: input.siteData as Json | null,
              userId,
            },
          ],
          { onConflict: "skip", conflictOn: ["userId", "placeId"] },
        );
        return row ? toBusiness(row) : null;
      } catch (error) {
        // Until the second multi-user migration, placeId alone is unique too,
        // and two inserts racing can be stopped by that constraint instead.
        if (hasSqlState(error, UNIQUE_VIOLATION)) return null;
        throw error;
      }
    },
    getBusiness,
    async findBusinessByPlaceId(placeId) {
      const row = await present().where({ placeId }).first();
      return row && toBusiness(row);
    },
    async findBusinessByPhone(phone) {
      const row = await present()
        .where({ phone })
        .orderBy((b) => b.seq.asc())
        .first();
      return row && toBusiness(row);
    },
    async listBusinesses(filter = {}) {
      const rows = await present()
        .with(optionalFilters({ state: filter.state }))
        .orderBy([(b) => b.createdAt.asc(), (b) => b.seq.asc()])
        .all();
      return rows.map(toBusiness);
    },
    async updateBusiness(id, patch) {
      const { siteData, ...rest } = defined(patch);
      const data = {
        ...rest,
        ...(siteData === undefined
          ? {}
          : { siteData: siteData as Json | null }),
      };
      if (Object.keys(data).length === 0) {
        return found(await getBusiness(id), id);
      }
      const [row] = await present().where({ id }).updateAll(data);
      return toBusiness(found(row, id));
    },
    async eraseBusinessData(id) {
      await Message.where({ businessId: id }).deleteAll();
      await Audit.where({ businessId: id }).deleteAll();
      await Preview.where({ businessId: id }).deleteAll();
      await Order.where({
        businessId: id,
        status: "PENDING",
        preferenceId: null,
      }).deleteAll();
      await Order.where({ businessId: id }).updateAll({ paymentUrl: null });
      await Business.where({ id }).updateAll({ payerEmail: null });
    },
    async removeBusiness(id) {
      const row = await Business.where({ id }).first();
      const phone = row?.phone;
      // A deleted business's number is kept only on the opt-out list, which
      // already stops everyone from writing to it.
      if (phone && (await OptOut.where({ phone }).first())) {
        await ContactedPhone.where({ phone, userId }).deleteAll();
      }
      await Business.where({ id }).updateAll({
        // The placeId of a client who wrote first is their number.
        ...(row && isInbound(row) ? { placeId: removedPlaceId(id) } : {}),
        state: REMOVED,
        category: "",
        zone: "",
        phone: null,
        siteData: null,
        handoff: false,
        contactedAt: null,
        design: null,
        payerEmail: null,
      });
    },

    async saveAudit(audit) {
      await tables.Audit.create({ ...audit, id: crypto.randomUUID(), userId });
    },
    async getAudit(businessId) {
      const row = await Audit.where({ businessId })
        .orderBy([(a) => a.createdAt.desc(), (a) => a.seq.desc()])
        .first();
      if (!row) return null;
      const audit = omit(row, "id", "seq", "userId");
      return { ...audit, findings: [...audit.findings] };
    },

    async insertMessage(message) {
      if (opensContact(message) && !(await reservePhone(message.businessId))) {
        return null;
      }
      const { test, ...input } = message;
      const data = {
        ...input,
        testSend: test ?? null,
        id: crypto.randomUUID(),
        userId,
      };
      // A message without externalId has nothing to conflict on.
      if (data.externalId === null) {
        return toMessage(await tables.Message.create(data));
      }
      const [row] = await tables.Message.createAll([data], {
        onConflict: "skip",
        conflictOn: ["externalId"],
      });
      return row ? toMessage(row) : null;
    },
    getMessage,
    async findMessageByExternalId(externalId) {
      const row = await Message.where({ externalId }).first();
      return row && toMessage(row);
    },
    async listMessages(filter = {}) {
      const { businessId, direction, kind, since } = filter;
      const rows = await Message.with(
        optionalFilters({
          businessId: businessId || undefined,
          direction,
          kind,
        }),
      )
        .with((q) => since && q.where((m) => m.createdAt.gte(since)))
        .orderBy([(m) => m.createdAt.asc(), (m) => m.seq.asc()])
        .all();
      return rows.map(toMessage);
    },
    async updateMessage(id, patch) {
      const data = defined(patch);
      if (Object.keys(data).length === 0) {
        return found(await getMessage(id), id);
      }
      const [row] = await Message.where({ id }).updateAll(data);
      return toMessage(found(row, id));
    },

    async insertPreview(preview) {
      await tables.Preview.create({
        ...preview,
        data: preview.data as unknown as Json,
        userId,
      });
    },
    async getPreview(token) {
      const row = await Preview.where({ token }).first();
      return row && toPreview(row);
    },
    async listPreviews(businessId) {
      const rows = await Preview.where({ businessId })
        .orderBy([(p) => p.createdAt.asc(), (p) => p.seq.asc()])
        .all();
      return rows.map(toPreview);
    },

    async insertOrder(input) {
      return toOrder(
        await tables.Order.create({
          ...input,
          id: crypto.randomUUID(),
          userId,
        }),
      );
    },
    getOrder,
    async findOrderByDownloadToken(downloadToken) {
      const row = await Order.where({ downloadToken }).first();
      return row && toOrder(row);
    },
    async findOrderByPaymentId(paymentId) {
      const row = await Order.where({ paymentId }).first();
      return row && toOrder(row);
    },
    async listOrders(filter = {}) {
      const rows = await Order.with(
        optionalFilters({
          businessId: filter.businessId || undefined,
          status: filter.status,
        }),
      )
        .orderBy([(o) => o.createdAt.asc(), (o) => o.seq.asc()])
        .all();
      return rows.map(toOrder);
    },
    async updateOrder(id, patch) {
      const data = defined(patch);
      if (Object.keys(data).length === 0) {
        return found(await getOrder(id), id);
      }
      const [row] = await Order.where({ id }).updateAll(data);
      return toOrder(found(row, id));
    },
    async markOrderPaid(id, paymentId) {
      try {
        // One conditional UPDATE: the status check and the write are atomic,
        // and the unique index rejects a payment applied to another order.
        const [row] = await Order.where({ id, status: "PENDING" }).updateAll({
          status: "PAID",
          paymentId,
        });
        return row ? toOrder(row) : null;
      } catch (error) {
        if (hasSqlState(error, UNIQUE_VIOLATION)) return null;
        throw error;
      }
    },

    async recordReversal(id, { kind, amountArs, at }) {
      const data = { reversal: kind, reversedArs: amountArs, reversedAt: at };
      const weaker = REVERSAL_KINDS.slice(0, REVERSAL_KINDS.indexOf(kind));
      // Each UPDATE checks and writes at once, so of two racing reports one
      // wins. Together they say what `isNews` says.
      const [first] = await Order.where({ id })
        .where((o) => o.reversal.isNull())
        .updateAll(data);
      if (first) return toOrder(first);
      if (weaker.length > 0) {
        const [worse] = await Order.where({ id })
          .where((o) => o.reversal.in(weaker))
          .updateAll(data);
        if (worse) return toOrder(worse);
      }
      const [more] = await Order.where({ id, reversal: kind })
        .where((o) => o.reversedArs.lt(amountArs))
        .updateAll(data);
      return more ? toOrder(more) : null;
    },

    async addOptOut(optOut) {
      await OptOut.createAll([optOut], {
        onConflict: "skip",
        conflictOn: ["phone"],
      });
    },
    async isOptedOut(phone) {
      return (await OptOut.where({ phone }).first()) !== null;
    },

    async insertTarget(input) {
      const row = {
        category: input.category,
        zone: input.zone,
        id: crypto.randomUUID(),
        active: true,
        lastRunAt: null,
        userId,
      };
      const location = {
        zonePlaceId: input.zonePlaceId ?? null,
        radiusKm: input.radiusKm ?? null,
      };
      return untilMigrated(
        async () =>
          toTarget(await tables.SearchTarget.create({ ...row, ...location })),
        async () => {
          // A location has nowhere to be kept yet: better to fail than to
          // store a target that would search wider than asked.
          if (location.zonePlaceId) {
            throw new Error(
              "zonePlaceId cannot be saved: the database is not migrated yet",
            );
          }
          const saved = await tables.SearchTarget.select(
            ...BEFORE_LOCATION,
          ).create(row);
          return toTarget({ ...saved, ...NO_LOCATION });
        },
      );
    },
    getTarget,
    async listTargets() {
      const ordered = SearchTarget.orderBy((t) => t.seq.asc());
      return untilMigrated(
        async () => (await ordered.all()).map(toTarget),
        async () =>
          (await ordered.select(...BEFORE_LOCATION).all()).map((row) =>
            toTarget({ ...row, ...NO_LOCATION }),
          ),
      );
    },
    async updateTarget(id, patch) {
      const data = defined(patch);
      if (Object.keys(data).length === 0) {
        return found(await getTarget(id), id);
      }
      const matching = SearchTarget.where({ id });
      return untilMigrated(
        async () => {
          const [row] = await matching.updateAll(data);
          return toTarget(found(row, id));
        },
        async () => {
          const [row] = await matching
            .select(...BEFORE_LOCATION)
            .updateAll(data);
          return toTarget({ ...found(row, id), ...NO_LOCATION });
        },
      );
    },
    async removeTarget(id) {
      await SearchTarget.where({ id }).deleteAll();
    },

    async getSettings() {
      const defaults = () => ({ ...DEFAULT_SETTINGS });
      return untilMigrated(
        async () => {
          const row = await Settings.first();
          return row ? toSettings(row) : defaults();
        },
        () =>
          untilMigrated(
            async () => {
              const row = await Settings.select(...BEFORE_MESSAGES).first();
              return row ? toSettings({ ...row, ...NO_MESSAGES }) : defaults();
            },
            async () => {
              const row = await Settings.select(...BEFORE_PROVIDER).first();
              return row ? toSettings({ ...row, ...NO_PROVIDER }) : defaults();
            },
          ),
      );
    },
    async updateSettings(patch) {
      const data = defined(patch);
      // A patch naming a column that is not there yet still fails: there is
      // nowhere to keep it. Conflicts on the primary key, one row per user.
      return untilMigrated(
        async () =>
          toSettings(
            await tables.Settings.upsert({
              create: { ...toRow({ ...DEFAULT_SETTINGS, ...data }), userId },
              update: toRow(data),
            }),
          ),
        () =>
          untilMigrated(
            async () => {
              const known = omit(
                omit(DEFAULT_SETTINGS, "quoteMessage"),
                "replyStyle",
              );
              const row = await tables.Settings.select(
                ...BEFORE_MESSAGES,
              ).upsert({
                create: { ...toRow({ ...known, ...data }), userId },
                update: toRow(data),
              });
              return toSettings({ ...row, ...NO_MESSAGES });
            },
            async () => {
              const known = omit(
                omit(omit(DEFAULT_SETTINGS, "quoteMessage"), "replyStyle"),
                "aiProvider",
              );
              const row = await tables.Settings.select(
                ...BEFORE_PROVIDER,
              ).upsert({
                create: { ...toRow({ ...known, ...data }), userId },
                update: toRow(data),
              });
              return toSettings({ ...row, ...NO_PROVIDER });
            },
          ),
      );
    },
  };
}

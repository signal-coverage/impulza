import { optionalFilters } from "@prisma/orm-postgres/orm-client";
import type { DesignId } from "@/src/domain/design";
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
import { DEFAULT_SETTINGS, type Store } from "@/src/ports/store";
import type { Db } from "@/src/prisma/db";

const SETTINGS_ID = 1;
const UNIQUE_VIOLATION = "23505";
/** The state of the row a removed business leaves to keep its placeId. */
const REMOVED = "REMOVED";

/** Keys set to undefined mean "leave as it is". */
function defined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

function isUniqueViolation(error: unknown): boolean {
  for (let cause = error; cause instanceof Object;) {
    const { sqlState, cause: next } = cause as {
      sqlState?: unknown;
      cause?: unknown;
    };
    if (sqlState === UNIQUE_VIOLATION) return true;
    cause = next;
  }
  return false;
}

function found<T>(row: T | null | undefined, id: string): T {
  if (!row) throw new Error(`Record ${id} not found`);
  return row;
}

// Rows carry `seq` (and nullable columns) the domain types do not have.

function omit<T extends object, K extends keyof T>(row: T, key: K): Omit<T, K> {
  const copy = { ...row };
  delete copy[key];
  return copy;
}

type Json = Record<string, never>;

interface BusinessRow extends Omit<
  Business,
  "state" | "offer" | "siteData" | "design" | "payerEmail"
> {
  seq: number;
  state: string;
  offer: string;
  siteData: unknown;
  design: string | null;
  payerEmail: string | null;
}

function toBusiness({ design, payerEmail, ...row }: BusinessRow): Business {
  return {
    ...(omit(row, "seq") as Business),
    ...(design === null ? {} : { design: design as DesignId }),
    ...(payerEmail === null ? {} : { payerEmail }),
  };
}

interface MessageRow extends Omit<
  Message,
  "direction" | "author" | "kind" | "status" | "mediaId" | "purpose" | "test"
> {
  seq: number;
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
    ...(omit(row, "seq") as Message),
    ...(mediaId === null ? {} : { mediaId }),
    ...(purpose === null ? {} : { purpose: purpose as TemplatePurpose }),
    ...(testSend ? { test: true } : {}),
  };
}

interface OrderRow extends Omit<Order, "status" | "reversal"> {
  seq: number;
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
    ...(omit(row, "seq") as Order),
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
  row: Omit<Preview, "data"> & { seq: number; data: unknown },
): Preview {
  return omit(row, "seq") as Preview;
}

function toTarget(row: SearchTarget & { seq: number }): SearchTarget {
  return omit(row, "seq");
}

interface SettingsRow extends Omit<Settings, "followUpEnabled" | "templates"> {
  id: number;
  followUpEnabled: boolean | null;
  templates: unknown;
}

function toSettings(row: SettingsRow): Settings {
  return {
    ...omit(row, "id"),
    followUpEnabled: row.followUpEnabled ?? false,
    templates: (row.templates ?? {}) as Settings["templates"],
  };
}

/** The templates are JSON to the database. */
const toRow = <T extends Partial<Settings>>({ templates, ...rest }: T) => ({
  ...rest,
  ...(templates === undefined
    ? {}
    : { templates: templates as unknown as Json }),
});

/** The Store on PostgreSQL. Uniqueness and payment races are left to it. */
export function createPrismaStore(db: Db): Store {
  const {
    Business,
    Audit,
    Message,
    Preview,
    Order,
    OptOut,
    SearchTarget,
    Settings,
  } = db.orm.public;

  /** Businesses that were not removed. */
  const present = () => Business.where((b) => b.state.neq(REMOVED));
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
  const getTarget = async (id: string) => {
    const row = await SearchTarget.where({ id }).first();
    return row && toTarget(row);
  };

  return {
    async insertBusiness(input) {
      const [row] = await Business.createAll(
        [
          {
            ...input,
            id: crypto.randomUUID(),
            siteData: input.siteData as Json | null,
          },
        ],
        { onConflict: "skip", conflictOn: ["placeId"] },
      );
      return row ? toBusiness(row) : null;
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
      await Business.where({ id }).updateAll({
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
      await Audit.create({ ...audit, id: crypto.randomUUID() });
    },
    async getAudit(businessId) {
      const row = await Audit.where({ businessId })
        .orderBy([(a) => a.createdAt.desc(), (a) => a.seq.desc()])
        .first();
      if (!row) return null;
      const audit = omit(omit(row, "id"), "seq");
      return { ...audit, findings: [...audit.findings] };
    },

    async insertMessage({ test, ...input }) {
      const data = {
        ...input,
        testSend: test ?? null,
        id: crypto.randomUUID(),
      };
      // A message without externalId has nothing to conflict on.
      if (data.externalId === null) {
        return toMessage(await Message.create(data));
      }
      const [row] = await Message.createAll([data], {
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
      await Preview.create({
        ...preview,
        data: preview.data as unknown as Json,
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
      return toOrder(await Order.create({ ...input, id: crypto.randomUUID() }));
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
        if (isUniqueViolation(error)) return null;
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
      return toTarget(
        await SearchTarget.create({
          ...input,
          id: crypto.randomUUID(),
          active: true,
          lastRunAt: null,
        }),
      );
    },
    getTarget,
    async listTargets() {
      const rows = await SearchTarget.orderBy((t) => t.seq.asc()).all();
      return rows.map(toTarget);
    },
    async updateTarget(id, patch) {
      const data = defined(patch);
      if (Object.keys(data).length === 0) {
        return found(await getTarget(id), id);
      }
      const [row] = await SearchTarget.where({ id }).updateAll(data);
      return toTarget(found(row, id));
    },
    async removeTarget(id) {
      await SearchTarget.where({ id }).deleteAll();
    },

    async getSettings() {
      const row = await Settings.where({ id: SETTINGS_ID }).first();
      return row ? toSettings(row) : { ...DEFAULT_SETTINGS };
    },
    async updateSettings(patch) {
      const data = defined(patch);
      return toSettings(
        await Settings.upsert({
          create: toRow({ ...DEFAULT_SETTINGS, ...data, id: SETTINGS_ID }),
          update: toRow(data),
        }),
      );
    },
  };
}

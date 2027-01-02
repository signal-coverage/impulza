import { isInbound } from "@/src/domain/inbound";
import { isNews } from "@/src/domain/reversal";
import type {
  Audit,
  Business,
  Message,
  OptOut,
  Order,
  Preview,
  SearchTarget,
  Settings,
} from "@/src/domain/types";
import { DEFAULT_SETTINGS, type Store } from "@/src/ports/store";

export interface MemoryData {
  businesses?: Business[];
  audits?: Audit[];
  messages?: Message[];
  previews?: Preview[];
  orders?: Order[];
  optOuts?: OptOut[];
  targets?: SearchTarget[];
  settings?: Partial<Settings>;
}

// Records are copied on the way in and out, as a database would.
const copy = <T>(value: T): T => structuredClone(value);
const copyOrNull = <T>(value: T | undefined): T | null =>
  value === undefined ? null : copy(value);
const byCreation = <T extends { createdAt: Date }>(a: T, b: T) =>
  a.createdAt.getTime() - b.createdAt.getTime();

function patchById<T extends { id: string }>(
  rows: T[],
  id: string,
  patch: Partial<T>,
): T {
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) throw new Error(`Record ${id} not found`);
  Object.assign(row, copy(patch));
  return copy(row);
}

export function createMemoryStore(initial: MemoryData = {}): Store {
  const data = copy(initial);
  const businesses = data.businesses ?? [];
  const audits = data.audits ?? [];
  const messages = data.messages ?? [];
  const previews = data.previews ?? [];
  const orders = data.orders ?? [];
  const optOuts = new Map((data.optOuts ?? []).map((o) => [o.phone, o]));
  /** The placeIds of removed businesses, which stay taken. */
  const removedPlaces = new Set<string>();
  let targets = data.targets ?? [];
  let settings: Settings = { ...DEFAULT_SETTINGS, ...data.settings };

  const drop = <T>(rows: T[], matches: (row: T) => boolean) => {
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      if (matches(rows[i])) rows.splice(i, 1);
    }
  };
  const insert = <T>(rows: T[], row: T): T => {
    rows.push(copy(row));
    return copy(row);
  };
  const withId = <T>(input: T) => ({ ...input, id: crypto.randomUUID() });

  return {
    async insertBusiness(input) {
      const taken =
        removedPlaces.has(input.placeId) ||
        businesses.some((b) => b.placeId === input.placeId);
      if (taken) return null;
      return insert(businesses, withId(input));
    },
    async getBusiness(id) {
      return copyOrNull(businesses.find((b) => b.id === id));
    },
    async findBusinessByPlaceId(placeId) {
      return copyOrNull(businesses.find((b) => b.placeId === placeId));
    },
    async findBusinessByPhone(phone) {
      return copyOrNull(businesses.find((b) => b.phone === phone));
    },
    async listBusinesses(filter = {}) {
      return copy(
        businesses
          .filter((b) => !filter.state || b.state === filter.state)
          .sort(byCreation),
      );
    },
    async updateBusiness(id, { design, payerEmail, ...patch }) {
      const updated = patchById<Business>(businesses, id, patch);
      // Null forgets an optional field, which a database reads back as absent.
      const row = businesses.find((b) => b.id === id)!;
      if (design === null) delete row.design;
      else if (design !== undefined) row.design = design;
      if (payerEmail === null) delete row.payerEmail;
      else if (payerEmail !== undefined) row.payerEmail = payerEmail;
      return design === undefined && payerEmail === undefined
        ? updated
        : copy(row);
    },
    async eraseBusinessData(id) {
      const own = (row: { businessId: string }) => row.businessId === id;
      drop(messages, own);
      drop(audits, own);
      drop(previews, own);
      drop(
        orders,
        (o) => own(o) && o.status === "PENDING" && o.preferenceId === null,
      );
      for (const order of orders.filter(own)) order.paymentUrl = null;
      for (const business of businesses) {
        if (business.id === id) delete business.payerEmail;
      }
    },
    async removeBusiness(id) {
      const business = businesses.find((b) => b.id === id);
      if (!business) return;
      // The placeId of a client who wrote first is their number: not kept.
      if (!isInbound(business)) removedPlaces.add(business.placeId);
      drop(businesses, (b) => b.id === id);
    },

    async saveAudit(audit) {
      insert(audits, audit);
    },
    async getAudit(businessId) {
      const own = audits.filter((a) => a.businessId === businessId);
      return copyOrNull(own.sort(byCreation).at(-1));
    },

    async insertMessage(input) {
      const duplicate =
        input.externalId !== null &&
        messages.some((m) => m.externalId === input.externalId);
      return duplicate ? null : insert(messages, withId(input));
    },
    async getMessage(id) {
      return copyOrNull(messages.find((m) => m.id === id));
    },
    async findMessageByExternalId(externalId) {
      return copyOrNull(messages.find((m) => m.externalId === externalId));
    },
    async listMessages(filter = {}) {
      const { businessId, direction, kind, since } = filter;
      return copy(
        messages
          .filter(
            (m) =>
              (!businessId || m.businessId === businessId) &&
              (!direction || m.direction === direction) &&
              (!kind || m.kind === kind) &&
              (!since || m.createdAt >= since),
          )
          .sort(byCreation),
      );
    },
    async updateMessage(id, patch) {
      return patchById<Message>(messages, id, patch);
    },

    async insertPreview(preview) {
      insert(previews, preview);
    },
    async getPreview(token) {
      return copyOrNull(previews.find((p) => p.token === token));
    },
    async listPreviews(businessId) {
      return copy(
        previews.filter((p) => p.businessId === businessId).sort(byCreation),
      );
    },

    async insertOrder(input) {
      return insert(orders, withId(input));
    },
    async getOrder(id) {
      return copyOrNull(orders.find((o) => o.id === id));
    },
    async findOrderByDownloadToken(downloadToken) {
      return copyOrNull(orders.find((o) => o.downloadToken === downloadToken));
    },
    async findOrderByPaymentId(paymentId) {
      return copyOrNull(orders.find((o) => o.paymentId === paymentId));
    },
    async listOrders(filter = {}) {
      const { businessId, status } = filter;
      return copy(
        orders
          .filter(
            (o) =>
              (!businessId || o.businessId === businessId) &&
              (!status || o.status === status),
          )
          .sort(byCreation),
      );
    },
    async updateOrder(id, patch) {
      return patchById<Order>(orders, id, patch);
    },
    async markOrderPaid(id, paymentId) {
      const order = orders.find((o) => o.id === id);
      const used = orders.some((o) => o.paymentId === paymentId);
      if (order?.status !== "PENDING" || used) return null;
      return patchById<Order>(orders, id, { status: "PAID", paymentId });
    },
    async recordReversal(id, reversal) {
      const order = orders.find((o) => o.id === id);
      if (!order || !isNews(order.reversal, reversal)) return null;
      return patchById<Order>(orders, id, { reversal });
    },

    async addOptOut(optOut) {
      if (!optOuts.has(optOut.phone)) optOuts.set(optOut.phone, copy(optOut));
    },
    async isOptedOut(phone) {
      return optOuts.has(phone);
    },

    async insertTarget(input) {
      return insert(targets, {
        ...withId(input),
        zonePlaceId: input.zonePlaceId ?? null,
        radiusKm: input.radiusKm ?? null,
        active: true,
        lastRunAt: null,
      });
    },
    async getTarget(id) {
      return copyOrNull(targets.find((t) => t.id === id));
    },
    async listTargets() {
      return copy(targets);
    },
    async updateTarget(id, patch) {
      return patchById<SearchTarget>(targets, id, patch);
    },
    async removeTarget(id) {
      targets = targets.filter((t) => t.id !== id);
    },

    async getSettings() {
      return copy(settings);
    },
    async updateSettings(patch) {
      settings = { ...settings, ...copy(patch) };
      return copy(settings);
    },
  };
}

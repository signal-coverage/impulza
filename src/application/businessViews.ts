import type { PlaceDirectory } from "@/src/application/placeDirectory";
import { designForPreview } from "@/src/domain/design";
import {
  matchesFilters,
  matchesQuery,
  matchesShow,
  SHOWS,
  sortEntries,
  type Filters,
  type Show,
  type Sort,
} from "@/src/domain/pipeline";
import { resumeState } from "@/src/domain/recontact";
import { owesDelivery } from "@/src/domain/reversal";
import type {
  Business,
  Message,
  OrderStatus,
  ReversalKind,
} from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { PlaceSummary } from "@/src/ports/places";
import type { Store } from "@/src/ports/store";

const LOOKUPS_AT_ONCE = 8;

/** The name the client gave wins over the Maps listing. */
function displayName(business: Business, place: PlaceSummary | null): string {
  return (
    business.siteData?.name ||
    place?.name ||
    business.phone ||
    "Unnamed business"
  );
}

/** The name available without a billed lookup, if any. */
function knownName(
  directory: PlaceDirectory,
  business: Business,
): string | null {
  return (
    business.siteData?.name || directory.peek(business.placeId)?.name || null
  );
}

interface Entry {
  business: Business;
  name: string | null;
  contactedAt: Date | null;
  createdAt: Date;
  messageCount: number;
  owesDelivery: boolean;
  reversal: ReversalKind | null;
  /** Of the latest order. */
  orderStatus: OrderStatus | null;
}

async function toCard(
  deps: { store: Store; directory: PlaceDirectory },
  { business, messageCount, owesDelivery, reversal }: Entry,
  withAddress: boolean,
) {
  // A lookup is billed: not needed for a client's own name with no address.
  const needsPlace = withAddress || !business.siteData?.name;
  const [place, audit] = await Promise.all([
    needsPlace ? deps.directory.get(business.placeId) : null,
    deps.store.getAudit(business.id),
  ]);
  return {
    id: business.id,
    name: displayName(business, place),
    category: business.category,
    zone: business.zone,
    offer: business.offer,
    state: business.state,
    handoff: business.handoff,
    phone: business.phone,
    address: withAddress ? (place?.address ?? null) : null,
    firstFinding: audit?.findings[0] ?? null,
    contactedAt: business.contactedAt,
    createdAt: business.createdAt,
    messageCount,
    owesDelivery,
    reversal,
  };
}

export type PipelineCard = Awaited<ReturnType<typeof toCard>>;

export interface ListRequest {
  filters: Filters;
  sort: Sort;
  /** Only when the screen shows addresses: they always cost a lookup. */
  withAddress: boolean;
  /** The lists on screen, such as the columns of the board. */
  pages: Array<{ show: Show; limit: number; reversed?: boolean }>;
}

async function listEntries(deps: {
  store: Store;
  directory: PlaceDirectory;
}): Promise<Entry[]> {
  const [businesses, messages, orders] = await Promise.all([
    deps.store.listBusinesses(),
    deps.store.listMessages(),
    deps.store.listOrders(),
  ]);
  const owed = new Set(
    orders.filter(owesDelivery).map((order) => order.businessId),
  );
  const reversed = new Map(
    orders.flatMap((order) =>
      order.reversal ? [[order.businessId, order.reversal.kind] as const] : [],
    ),
  );
  // Listed oldest first, so the latest one stays.
  const statuses = new Map(
    orders.map((order) => [order.businessId, order.status]),
  );
  const counts = new Map<string, number>();
  for (const { businessId } of messages) {
    counts.set(businessId, (counts.get(businessId) ?? 0) + 1);
  }
  return businesses.map((business) => ({
    business,
    name: knownName(deps.directory, business),
    contactedAt: business.contactedAt,
    createdAt: business.createdAt,
    messageCount: counts.get(business.id) ?? 0,
    owesDelivery: owed.has(business.id),
    reversal: reversed.get(business.id) ?? null,
    orderStatus: statuses.get(business.id) ?? null,
  }));
}

const onList = (entry: Entry, show: Show) =>
  matchesShow(entry.business, show, entry.owesDelivery);

/** Whether an entry is on a list, as filtered on screen. */
const selected = (entry: Entry, show: Show, filters: Filters) =>
  onList(entry, show) &&
  matchesFilters(entry.business, filters) &&
  matchesQuery({ ...entry.business, name: entry.name }, filters.query);

async function toCards(
  deps: { store: Store; directory: PlaceDirectory },
  entries: Entry[],
  withAddress: boolean,
) {
  const cards = new Map<string, PipelineCard>();
  for (let i = 0; i < entries.length; i += LOOKUPS_AT_ONCE) {
    const batch = entries.slice(i, i + LOOKUPS_AT_ONCE);
    for (const card of await Promise.all(
      batch.map((entry) => toCard(deps, entry, withAddress)),
    )) {
      cards.set(card.id, card);
    }
  }
  return cards;
}

/**
 * The requested pages of the pipeline. Places are looked up only for the
 * businesses in them; filtering, ordering and counting use what is known.
 */
export async function listPages(
  deps: { store: Store; directory: PlaceDirectory },
  { filters, sort, withAddress, pages }: ListRequest,
) {
  const entries = await listEntries(deps);

  const lists = pages.map(({ show, limit, reversed }) => {
    const matches = entries.filter((entry) => selected(entry, show, filters));
    const page = sortEntries(matches, sort, reversed).slice(0, limit);
    return { show, reversed, total: matches.length, page };
  });

  const cards = await toCards(
    deps,
    lists.flatMap(({ page }) => page),
    withAddress,
  );
  const named = (entry: Entry) => ({
    ...entry,
    name: knownName(deps.directory, entry.business),
  });

  return {
    pages: lists.map(({ show, reversed, total, page }) => ({
      show,
      total,
      // Sorted again by name, with the names just loaded.
      cards: (sort === "name"
        ? sortEntries(page.map(named), sort, reversed)
        : page
      ).map((entry) => cards.get(entry.business.id)!),
    })),
    /** Businesses of these lists that name search and order cannot see. */
    unnamed: entries.filter(
      (entry) =>
        pages.some(({ show }) => onList(entry, show)) &&
        matchesFilters(entry.business, filters) &&
        knownName(deps.directory, entry.business) === null,
    ).length,
    counts: Object.fromEntries(
      SHOWS.map((show) => [
        show,
        entries.filter((entry) => onList(entry, show)).length,
      ]),
    ) as Record<Show, number>,
    categories: [...new Set(entries.map((e) => e.business.category))].sort(),
    zones: [...new Set(entries.map((e) => e.business.zone))].sort(),
  };
}

/**
 * Every business of a list, past the pages on screen, for acting on many at
 * once. No billed lookup: a business is labelled with what is already known.
 */
export async function matchingBusinesses(
  deps: { store: Store; directory: PlaceDirectory },
  { show, filters }: { show: Show; filters: Filters },
) {
  const entries = await listEntries(deps);
  return entries
    .filter((entry) => selected(entry, show, filters))
    .map(({ business, name, orderStatus }) => ({
      id: business.id,
      label: name ?? business.phone ?? `${business.category}, ${business.zone}`,
      state: business.state,
      orderStatus,
    }));
}

export type BusinessMatch = Awaited<
  ReturnType<typeof matchingBusinesses>
>[number];

/** Whether the owner may resume this chat now. */
async function resumable(
  { store, clock }: { store: Store; clock: Clock },
  business: Business,
  messages: Message[],
) {
  if (business.phone && (await store.isOptedOut(business.phone))) return null;
  const { testRecipient } = await store.getSettings();
  return resumeState(business, messages, { now: clock.now(), testRecipient });
}

export async function getBusinessDetail(
  deps: { store: Store; directory: PlaceDirectory; clock: Clock },
  id: string,
) {
  const business = await deps.store.getBusiness(id);
  if (!business) return null;
  const [place, audit, messages, orders, previews] = await Promise.all([
    deps.directory.get(business.placeId),
    deps.store.getAudit(id),
    deps.store.listMessages({ businessId: id }),
    deps.store.listOrders({ businessId: id }),
    deps.store.listPreviews(id),
  ]);
  const order = orders.at(-1) ?? null;
  const preview = previews.at(-1);
  return {
    business,
    name: displayName(business, place),
    address: place?.address ?? null,
    website: place?.website ?? null,
    audit,
    messages,
    resume: await resumable(deps, business, messages),
    order,
    design: {
      chosen: business.design ?? null,
      /** What the next preview gets without a choice. */
      automatic: designForPreview(
        { category: business.category },
        preview?.data,
      ),
      /** The look of the latest link made for the client. */
      sent: preview ? (preview.data.design ?? "CLASSIC") : null,
    },
    // Relative links, so they work wherever the panel is open.
    previewPath: preview ? `/p/${preview.token}` : null,
    downloadPath:
      order && order.status !== "PENDING" ? `/d/${order.downloadToken}` : null,
  };
}

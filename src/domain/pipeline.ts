import type { BusinessState, Offer } from "@/src/domain/types";
import { waitsForOwner } from "@/src/domain/waiting";

/** How the panel pages, filters and orders businesses. */
export const PAGE_SIZE = 10;

export const SHOWS = [
  "all",
  "waiting",
  "paid",
  "NEW",
  "CONTACTED",
  "UNREACHABLE",
  "REPLIED",
  "PREVIEW_SENT",
  "PAID",
  "DELIVERED",
  "LOST",
  "OPTED_OUT",
] as const satisfies ReadonlyArray<"all" | "waiting" | "paid" | BusinessState>;

export type Show = (typeof SHOWS)[number];

export const SORT_IDS = ["newest", "oldest", "name", "messages"] as const;

export type Sort = (typeof SORT_IDS)[number];

export interface Filters {
  query: string;
  offer: Offer | "";
  category: string;
  zone: string;
}

export const NO_FILTERS: Filters = {
  query: "",
  offer: "",
  category: "",
  zone: "",
};

export function matchesShow(
  business: { state: BusinessState; handoff: boolean },
  show: Show,
  /** A paid order whose site was not delivered. */
  owesDelivery: boolean,
): boolean {
  if (show === "all") return true;
  if (show === "waiting") return waitsForOwner(business, owesDelivery);
  if (show === "paid") {
    return business.state === "PAID" || business.state === "DELIVERED";
  }
  return business.state === show;
}

/** Every filter but the search text. */
export function matchesFilters(
  business: { offer: Offer; category: string; zone: string },
  filters: Filters,
): boolean {
  return (
    (!filters.offer || business.offer === filters.offer) &&
    (!filters.category || business.category === filters.category) &&
    (!filters.zone || business.zone === filters.zone)
  );
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Searches what is known without asking anyone: `name` is null when unknown. */
export function matchesQuery(
  business: {
    name: string | null;
    phone: string | null;
    category: string;
    zone: string;
  },
  query: string,
): boolean {
  const text = fold(query.trim());
  const texts = [business.name ?? "", business.category, business.zone];
  if (texts.some((value) => fold(value).includes(text))) return true;
  const digits = text.replace(/[\s()+-]/g, "");
  return /^\d+$/.test(digits) && Boolean(business.phone?.includes(digits));
}

export interface SortEntry {
  /** Null when no name is known. */
  name: string | null;
  contactedAt: Date | null;
  createdAt: Date;
  messageCount: number;
}

const date = (entry: SortEntry) =>
  (entry.contactedAt ?? entry.createdAt).getTime();

const COMPARE: Record<Sort, (a: SortEntry, b: SortEntry) => number> = {
  newest: (a, b) => date(b) - date(a),
  oldest: (a, b) => date(a) - date(b),
  name: (a, b) => (a.name ?? "").localeCompare(b.name ?? "", "es"),
  messages: (a, b) => b.messageCount - a.messageCount,
};

export function sortEntries<T extends SortEntry>(
  entries: T[],
  sort: Sort,
  reversed = false,
): T[] {
  // Without a name there is nothing to order by: those go last either way.
  const last = sort === "name" ? entries.filter((e) => e.name === null) : [];
  const sorted = entries
    .filter((entry) => !last.includes(entry))
    .sort(COMPARE[sort]);
  if (reversed) sorted.reverse();
  return [...sorted, ...last.sort(COMPARE.newest)];
}

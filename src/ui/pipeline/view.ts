import {
  NO_FILTERS,
  type Filters,
  type Show,
  type Sort,
} from "@/src/domain/pipeline";
import type { Offer } from "@/src/domain/types";

export const SORTS: Record<Sort, string> = {
  newest: "Newest contact",
  oldest: "Oldest contact",
  name: "Name",
  messages: "Most messages",
};

export const OFFERS: Array<[Offer, string]> = [
  ["LANDING", "Landing page"],
  ["REDESIGN", "Redesign"],
];

/** Options whose text is their value. */
export const asOptions = (values: string[]) =>
  values.map((value): [string, string] => [value, value]);

export interface Column {
  title: string;
  show: Show;
  closed?: boolean;
}

export const COLUMNS: Column[] = [
  { title: "Contacted", show: "CONTACTED" },
  { title: "Negotiation", show: "REPLIED" },
  { title: "Preview sent", show: "PREVIEW_SENT" },
  { title: "Deal closed", show: "paid", closed: true },
];

/**
 * What a filter can choose: what businesses and search targets have, and the
 * current choice even when nothing has it anymore.
 */
export function filterChoices(
  found: string[],
  queued: string[],
  chosen: string,
): string[] {
  return [...new Set([...found, ...queued, chosen])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "es"));
}

type Target = Pick<Filters, "category" | "zone">;

/** Whether the list shows exactly what this target searches for. */
export function isPicked(filters: Filters, { category, zone }: Target) {
  return filters.category === category && filters.zone === zone;
}

/** Shows the businesses of a target, or lets go of the one already shown. */
export function pickTarget(filters: Filters, target: Target): Filters {
  const { category, zone } = isPicked(filters, target) ? NO_FILTERS : target;
  return { ...filters, category, zone };
}

/** Names are only loaded for businesses seen lately, so say what is missed. */
export function missingNames(
  unnamed: number,
  { query, sort }: Pick<Filters, "query"> & { sort: Sort },
): string | null {
  if (unnamed === 0 || (!query.trim() && sort !== "name")) return null;
  const one = unnamed === 1;
  return `${unnamed} ${one ? "business has" : "businesses have"} no name loaded yet, so name search and name order skip ${one ? "it" : "them"}. Phone, category and zone are still searched.`;
}

import type { Filters, Show, Sort } from "@/src/domain/pipeline";

export const SORTS: Record<Sort, string> = {
  newest: "Newest contact",
  oldest: "Oldest contact",
  name: "Name",
  messages: "Most messages",
};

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

/** Names are only loaded for businesses seen lately, so say what is missed. */
export function missingNames(
  unnamed: number,
  { query, sort }: Pick<Filters, "query"> & { sort: Sort },
): string | null {
  if (unnamed === 0 || (!query.trim() && sort !== "name")) return null;
  const one = unnamed === 1;
  return `${unnamed} ${one ? "business has" : "businesses have"} no name loaded yet, so name search and name order skip ${one ? "it" : "them"}. Phone, category and zone are still searched.`;
}

/** Selecting several businesses and doing the same thing to each. */
import type { BusinessMatch } from "@/src/application/businessViews";
import { canTransition } from "@/src/domain/state";

export function withSelected(
  selected: ReadonlySet<string>,
  id: string,
  on: boolean,
): Set<string> {
  const next = new Set(selected);
  if (on) next.add(id);
  else next.delete(id);
  return next;
}

/**
 * What the selection amounts to among the businesses that match now: one that
 * was deleted or left the list no longer counts.
 */
export function summarize(
  matching: BusinessMatch[],
  selected: ReadonlySet<string>,
) {
  const chosen = matching.filter((match) => selected.has(match.id));
  const all = matching.length > 0 && chosen.length === matching.length;
  const withOrder = (status: BusinessMatch["orderStatus"]) =>
    chosen.filter((match) => match.orderStatus === status).length;
  return {
    chosen,
    all,
    some: chosen.length > 0 && !all,
    losable: chosen.filter((match) => canTransition(match.state, "LOST")),
    /** Paid, with no site yet. */
    undelivered: withOrder("PAID"),
    /** With a payment link that can still be paid. */
    payable: withOrder("PENDING"),
  };
}

export interface BulkResult {
  done: string[];
  failed: Array<{ id: string; label: string; message: string }>;
}

/**
 * One at a time, so a slow or failing one holds back nothing else, and a
 * request never takes longer than a single action.
 */
export async function runBulk(
  items: ReadonlyArray<{ id: string; label: string }>,
  action: (id: string) => Promise<unknown>,
  onProgress: (finished: number) => void = () => {},
): Promise<BulkResult> {
  const result: BulkResult = { done: [], failed: [] };
  onProgress(0);
  for (const [index, { id, label }] of items.entries()) {
    try {
      await action(id);
      result.done.push(id);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.failed.push({ id, label, message });
    }
    onProgress(index + 1);
  }
  return result;
}

const NAMED_FAILURES = 3;

/** What to tell the owner: a partial failure is an error, not a success. */
export function describeBulk(
  verb: "Deleted" | "Marked lost",
  { done, failed }: BulkResult,
): { notice: string | null; error: string | null } {
  if (failed.length === 0) {
    const noun = done.length === 1 ? "business" : "businesses";
    return { notice: `${verb} ${done.length} ${noun}.`, error: null };
  }
  const named = failed
    .slice(0, NAMED_FAILURES)
    .map(({ label, message }) => `${label} (${message.replace(/\.+$/, "")})`)
    .join(", ");
  const rest = failed.length - NAMED_FAILURES;
  const still = failed.length === 1 ? "is" : "are";
  return {
    notice: null,
    error: `${verb} ${done.length} of ${done.length + failed.length}. ${failed.length} failed and ${still} still selected: ${named}${rest > 0 ? ` and ${rest} more` : ""}.`,
  };
}

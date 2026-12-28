/**
 * How far businesses got: contacted, replied, preview sent, sold. A step counts
 * everyone who ever reached it, so advancing, being lost or opting out later
 * does not take a business out of it. Test traffic is left out.
 */
import { mayHaveLeft, templatesFor } from "@/src/domain/recontact";
import { isFullyReversed } from "@/src/domain/reversal";
import type {
  Business,
  BusinessState,
  Message,
  Order,
} from "@/src/domain/types";

export type FunnelStepId = "contacted" | "replied" | "previewSent" | "sold";

export interface Funnel {
  steps: Array<{
    id: FunnelStepId;
    count: number;
    /** Share of the previous step, 0 to 1. Null when there is none. */
    fromPrevious: number | null;
  }>;
  /** Sales whose money all went back: they are not in "sold". */
  reversed: number;
}

const PREVIEWED: BusinessState[] = ["PREVIEW_SENT", "PAID", "DELIVERED"];
const REPLIED: BusinessState[] = ["REPLIED", ...PREVIEWED];
const CONTACTED: BusinessState[] = ["CONTACTED", ...REPLIED];
const PREVIEW_LINK = /\/p\/[\w-]+/;

/**
 * Its first message only ever went to the test recipient, so whatever followed
 * was us trying the app out.
 */
function isTestRun(messages: Message[]): boolean {
  if (!messages.some((m) => m.direction === "OUT" && m.test)) return false;
  return !templatesFor(messages, "FIRST").some(
    (m) => mayHaveLeft(m) && !m.test,
  );
}

function stepsOf(business: Business, messages: Message[], orders: Order[]) {
  const contacted =
    business.contactedAt !== null || CONTACTED.includes(business.state);
  const paid = orders.filter((order) => order.status !== "PENDING");
  const sold = contacted && paid.some((order) => !isFullyReversed(order));

  const real = messages.filter((m) => !m.test);
  const previewTried = messages.filter(
    (m) => m.direction === "OUT" && PREVIEW_LINK.test(m.body),
  );
  // The state stands in for messages that do not tell, never for test ones.
  const previewSent =
    contacted &&
    (paid.length > 0 ||
      previewTried.some((m) => !m.test && m.status === "SENT") ||
      (PREVIEWED.includes(business.state) &&
        !previewTried.some((m) => m.test)));
  const replied =
    contacted &&
    (previewSent ||
      real.some((m) => m.direction === "IN") ||
      (REPLIED.includes(business.state) &&
        !messages.some((m) => m.direction === "IN" && m.test)));

  return {
    contacted,
    replied,
    previewSent,
    sold,
    reversed: contacted && paid.length > 0 && !sold,
  };
}

const grouped = <T extends { businessId: string }>(rows: T[]) => {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const own = groups.get(row.businessId);
    if (own) own.push(row);
    else groups.set(row.businessId, [row]);
  }
  return groups;
};

export function buildFunnel(
  businesses: Business[],
  messages: Message[],
  orders: Order[],
): Funnel {
  const messagesOf = grouped(messages);
  const ordersOf = grouped(orders);
  const reached = businesses.flatMap((business) => {
    const own = messagesOf.get(business.id) ?? [];
    return isTestRun(own)
      ? []
      : [stepsOf(business, own, ordersOf.get(business.id) ?? [])];
  });

  const ids: FunnelStepId[] = ["contacted", "replied", "previewSent", "sold"];
  const counts = ids.map((id) => reached.filter((steps) => steps[id]).length);
  return {
    steps: ids.map((id, index) => ({
      id,
      count: counts[index],
      fromPrevious:
        index === 0 || counts[index - 1] === 0
          ? null
          : counts[index] / counts[index - 1],
    })),
    reversed: reached.filter((steps) => steps.reversed).length,
  };
}

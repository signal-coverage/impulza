import { buildFunnel, type Funnel } from "@/src/domain/funnel";
import { keptArs, owesDelivery } from "@/src/domain/reversal";
import { argentinaDateKey, startOfArgentinaDay } from "@/src/domain/schedule";
import { waitsForOwner } from "@/src/domain/waiting";
import type { Clock } from "@/src/ports/clock";
import type { Store } from "@/src/ports/store";

const DAY_MS = 24 * 60 * 60_000;
const DAYS = 5;

export interface Stats {
  days: Array<{ date: string; contacted: number; replied: number }>;
  funnel: Funnel;
  /** The funnel's sales over its contacted businesses, 0 to 1. */
  successRate: number;
  /** Handoffs the owner still has to attend. */
  waiting: number;
  /** What was paid and not given back. */
  receivedArs: number;
  /** Refunded or charged back. */
  reversedArs: number;
}

export async function getStats(deps: {
  store: Store;
  clock: Clock;
}): Promise<Stats> {
  const [businesses, messages, orders] = await Promise.all([
    deps.store.listBusinesses(),
    deps.store.listMessages(),
    deps.store.listOrders(),
  ]);
  const inbound = messages.filter((m) => m.direction === "IN");

  // Messages come oldest first, so the first one seen is the first reply.
  const firstReplies = new Map<string, Date>();
  for (const message of inbound) {
    if (!firstReplies.has(message.businessId)) {
      firstReplies.set(message.businessId, message.createdAt);
    }
  }
  const replyDays = [...firstReplies.values()].map(argentinaDateKey);
  const contacted = businesses.filter((b) => b.contactedAt);
  const contactDays = contacted.map((b) => argentinaDateKey(b.contactedAt!));

  const today = startOfArgentinaDay(deps.clock.now()).getTime();
  const days = Array.from({ length: DAYS }, (_, i) => {
    const date = argentinaDateKey(new Date(today - (DAYS - 1 - i) * DAY_MS));
    return {
      date,
      contacted: contactDays.filter((day) => day === date).length,
      replied: replyDays.filter((day) => day === date).length,
    };
  });

  const funnel = buildFunnel(businesses, messages, orders);
  const [reached, , , sold] = funnel.steps.map((step) => step.count);
  const owed = new Set(orders.filter(owesDelivery).map((o) => o.businessId));
  const paid = orders.filter((o) => o.status !== "PENDING");
  const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);

  return {
    days,
    funnel,
    successRate: reached === 0 ? 0 : sold / reached,
    waiting: businesses.filter((b) => waitsForOwner(b, owed.has(b.id))).length,
    receivedArs: sum(paid.map(keptArs)),
    reversedArs: sum(paid.map((o) => o.reversal?.amountArs ?? 0)),
  };
}

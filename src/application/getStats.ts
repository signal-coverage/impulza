import { argentinaDateKey, startOfArgentinaDay } from "@/src/domain/schedule";
import type { BusinessState } from "@/src/domain/types";
import { waitsForOwner } from "@/src/domain/waiting";
import type { Clock } from "@/src/ports/clock";
import type { Store } from "@/src/ports/store";

const DAY_MS = 24 * 60 * 60_000;
const DAYS = 5;
const WON: BusinessState[] = ["PAID", "DELIVERED"];

export interface Stats {
  days: Array<{ date: string; contacted: number; replied: number }>;
  /** Paid businesses over contacted ones, 0 to 1. */
  successRate: number;
  /** Handoffs the owner still has to attend. */
  waiting: number;
  receivedArs: number;
}

export async function getStats(deps: {
  store: Store;
  clock: Clock;
}): Promise<Stats> {
  const [businesses, inbound, orders] = await Promise.all([
    deps.store.listBusinesses(),
    deps.store.listMessages({ direction: "IN" }),
    deps.store.listOrders(),
  ]);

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

  const won = contacted.filter((b) => WON.includes(b.state)).length;
  const owed = new Set(
    orders.filter((o) => o.status === "PAID").map((o) => o.businessId),
  );

  return {
    days,
    successRate: contacted.length === 0 ? 0 : won / contacted.length,
    waiting: businesses.filter((b) => waitsForOwner(b, owed.has(b.id))).length,
    receivedArs: orders
      .filter((o) => o.status !== "PENDING")
      .reduce((sum, o) => sum + o.amountArs, 0),
  };
}

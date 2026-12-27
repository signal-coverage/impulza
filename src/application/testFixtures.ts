/** Shared by the application tests only. */
import { createFakeMessenger, fixedClock } from "@/src/adapters/memory/fakes";
import { createMemoryStore, type MemoryData } from "@/src/adapters/memory/store";
import type { Business, Message } from "@/src/domain/types";

// 2026-12-27 12:00 in Argentina.
export const NOW = new Date("2026-12-27T15:00:00Z");

export const hoursAgo = (hours: number) =>
  new Date(NOW.getTime() - hours * 3_600_000);

export const business = (
  id: string,
  overrides: Partial<Business> = {},
): Business => ({
  id,
  placeId: `place-${id}`,
  state: "NEW",
  offer: "LANDING",
  category: "bakery",
  zone: "Palermo",
  phone: "+5491123456789",
  siteData: null,
  handoff: false,
  contactedAt: null,
  createdAt: hoursAgo(48),
  ...overrides,
});

export const message = (
  businessId: string,
  overrides: Partial<Message> = {},
): Message => ({
  id: crypto.randomUUID(),
  businessId,
  direction: "OUT",
  author: "SYSTEM",
  kind: "TEMPLATE",
  body: "hola",
  externalId: null,
  status: "SENT",
  createdAt: hoursAgo(1),
  ...overrides,
});

export const inbound = (businessId: string, createdAt: Date): Message =>
  message(businessId, {
    direction: "IN",
    author: "CLIENT",
    kind: "TEXT",
    status: "RECEIVED",
    createdAt,
  });

/** A store with outreach already unpaused. */
export function outreach(
  data: MemoryData = {},
  messenger = createFakeMessenger(),
) {
  return {
    store: createMemoryStore({
      ...data,
      settings: { paused: false, ...data.settings },
    }),
    messenger,
    clock: fixedClock(NOW),
  };
}

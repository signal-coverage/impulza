import { createFakePlaces } from "@/src/adapters/memory/fakes";
import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/src/adapters/memory/store";
import { listPages, type ListRequest } from "@/src/application/businessViews";
import { createPlaceDirectory } from "@/src/application/placeDirectory";
import { business, message, NOW } from "@/src/application/testFixtures";
import { NO_FILTERS } from "@/src/domain/pipeline";
import type { Business, Order, ReversalKind } from "@/src/domain/types";
import type { PlacesClient } from "@/src/ports/places";

const ids = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) =>
    String(from + i).padStart(2, "0"),
  );

/** Business `n` was created before business `n - 1`: newest first is 01, 02... */
const many = (count: number, overrides: Partial<Business> = {}) =>
  ids(1, count).map((id) =>
    business(id, {
      state: "CONTACTED",
      createdAt: new Date(NOW.getTime() - Number(id) * 3_600_000),
      ...overrides,
    }),
  );

/** Counts every billed details call. Place `place-xx` is named `Name xx`. */
function setup(businesses: Business[], names: Record<string, string> = {}) {
  const calls: string[] = [];
  const places: PlacesClient = {
    ...createFakePlaces(),
    details: async (placeId) => {
      calls.push(placeId);
      const id = placeId.replace("place-", "");
      return {
        placeId,
        name: names[id] ?? `Name ${id}`,
        phone: null,
        website: null,
        address: `Address ${id}`,
      };
    },
  };
  const clock = { now: () => NOW };
  const deps = {
    store: createMemoryStore({ businesses }),
    directory: createPlaceDirectory(places, clock),
  };
  const list = (request: Partial<ListRequest> = {}) =>
    listPages(deps, {
      filters: NO_FILTERS,
      sort: "newest",
      withAddress: true,
      pages: [{ show: "all", limit: 10 }],
      ...request,
    });
  return { calls, deps, list };
}

type Result = Awaited<ReturnType<typeof listPages>>;
const names = (result: Result, page = 0) =>
  result.pages[page].cards.map((card) => card.name);

describe("lookups only for what is shown", () => {
  it("looks up the first page and still counts everyone", async () => {
    const { calls, list } = setup(many(25));
    const result = await list();
    expect(calls).toEqual(ids(1, 10).map((id) => `place-${id}`));
    expect(result.pages[0].total).toBe(25);
    expect(result.pages[0].cards).toHaveLength(10);
  });

  it("only looks up the newly shown ones on show more", async () => {
    const { calls, list } = setup(many(25));
    await list();
    const result = await list({ pages: [{ show: "all", limit: 20 }] });
    expect(result.pages[0].cards).toHaveLength(20);
    expect(calls).toHaveLength(20);
  });

  it("pages every column on its own", async () => {
    const { calls, list } = setup([
      ...many(12),
      business("r", { state: "REPLIED" }),
      business("n", { state: "NEW" }),
    ]);
    const result = await list({
      pages: [
        { show: "CONTACTED", limit: 10 },
        { show: "REPLIED", limit: 10 },
        { show: "paid", limit: 10 },
      ],
    });
    expect(result.pages.map((p) => [p.show, p.total, p.cards.length])).toEqual([
      ["CONTACTED", 12, 10],
      ["REPLIED", 1, 1],
      ["paid", 0, 0],
    ]);
    expect(calls).toHaveLength(11);
    expect(calls).not.toContain("place-n");
  });

  it("counts, facets and totals need no lookup", async () => {
    const { calls, list } = setup([
      ...many(12),
      business("w", { state: "REPLIED", handoff: true, zone: "Lanús" }),
    ]);
    const result = await list({ pages: [{ show: "all", limit: 0 }] });
    expect(calls).toHaveLength(0);
    expect(result.counts).toMatchObject({
      all: 13,
      CONTACTED: 12,
      REPLIED: 1,
      waiting: 1,
      paid: 0,
    });
    expect(result.categories).toEqual(["bakery"]);
    expect(result.zones).toEqual(["Lanús", "Palermo"]);
  });

  it("skips the lookup for a client's own name when no address shows", async () => {
    const { calls, list } = setup(many(2, { siteData: { name: "Own" } }));
    const result = await list({ withAddress: false });
    expect(names(result)).toEqual(["Own", "Own"]);
    expect(result.pages[0].cards[0].address).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("looks it up when the address shows", async () => {
    const { calls, list } = setup(many(1, { siteData: { name: "Own" } }));
    const result = await list();
    expect(result.pages[0].cards[0]).toMatchObject({
      name: "Own",
      address: "Address 01",
    });
    expect(calls).toHaveLength(1);
  });

  it("applies filters before looking anything up", async () => {
    const { calls, list } = setup([
      ...many(12),
      business("z", { zone: "Lanús" }),
    ]);
    const result = await list({ filters: { ...NO_FILTERS, zone: "Lanús" } });
    expect(names(result)).toEqual(["Name z"]);
    expect(calls).toEqual(["place-z"]);
  });

  it("counts messages before paging by them", async () => {
    const { deps, list } = setup(many(12));
    await deps.store.insertMessage(message("12"));
    const result = await list({ sort: "messages" });
    expect(names(result)[0]).toBe("Name 12");
    expect(result.pages[0].cards[0].messageCount).toBe(1);
  });
});

describe("orders whose money went back", () => {
  const paid = (businessId: string, kind?: ReversalKind): Order => ({
    id: `o-${businessId}`,
    businessId,
    amountArs: 1000,
    status: "PAID",
    preferenceId: "pref",
    paymentId: "pay",
    paymentUrl: "https://pay",
    downloadToken: `d-${businessId}`,
    createdAt: NOW,
    ...(kind && { reversal: { kind, amountArs: 300, at: NOW } }),
  });

  it("marks the card, and owes a site only while the sale stands", async () => {
    const { deps, list } = setup(
      ["1", "2", "3"].map((id) => business(id, { state: "PAID" })),
    );
    for (const order of [
      paid("1"),
      paid("2", "REFUNDED"),
      paid("3", "PARTIAL_REFUND"),
    ]) {
      await deps.store.insertOrder(order);
      if (order.reversal) {
        const [saved] = await deps.store.listOrders({
          businessId: order.businessId,
        });
        await deps.store.recordReversal(saved.id, order.reversal);
      }
    }
    const result = await list({ pages: [{ show: "all", limit: 10 }] });
    const cards = result.pages[0].cards
      .map((c) => [c.id, c.reversal, c.owesDelivery])
      .sort();
    expect(cards).toEqual([
      ["1", null, true],
      ["2", "REFUNDED", false],
      ["3", "PARTIAL_REFUND", true],
    ]);
  });
});

describe("searching and sorting by name", () => {
  it("fetches nobody to search names it does not have", async () => {
    const { calls, list } = setup(many(25));
    const result = await list({
      filters: { ...NO_FILTERS, query: "name 2" },
    });
    expect(calls).toHaveLength(0);
    expect(result.pages[0].total).toBe(0);
    expect(result.unnamed).toBe(25);
  });

  it("matches names given by the client or already cached", async () => {
    const own = business("o", { siteData: { name: "Name given" } });
    const { calls, list } = setup([...many(25), own]);
    await list();
    calls.length = 0;

    const result = await list({ filters: { ...NO_FILTERS, query: "name" } });
    expect(result.pages[0].total).toBe(11);
    expect(calls).toHaveLength(0);
  });

  it("matches the phone without knowing the name", async () => {
    const { calls, list } = setup([
      ...many(12),
      business("p", { phone: "+5491177778888" }),
    ]);
    const result = await list({ filters: { ...NO_FILTERS, query: "7777" } });
    expect(names(result)).toEqual(["Name p"]);
    expect(calls).toEqual(["place-p"]);
  });

  it("reports only the names still unknown after the page loads", async () => {
    const { list } = setup(many(25));
    expect((await list()).unnamed).toBe(15);
  });

  it("orders known names first and looks up one page", async () => {
    const [first, second, ...rest] = many(25);
    const { calls, list } = setup(
      [
        { ...first, siteData: { name: "Zulu" } },
        { ...second, siteData: { name: "Mike" } },
        ...rest,
      ],
      { "03": "Alpha" },
    );
    const result = await list({ sort: "name", withAddress: false });
    expect(calls).toEqual(ids(3, 10).map((id) => `place-${id}`));
    // The page is sorted again with the names it has just loaded.
    expect(names(result)[0]).toBe("Alpha");
    expect(names(result).slice(-2)).toEqual(["Name 10", "Zulu"]);
    expect(result.pages[0].total).toBe(25);
  });
});

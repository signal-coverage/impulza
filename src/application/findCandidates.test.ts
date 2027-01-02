import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePlaces, fixedClock } from "@/src/adapters/memory/fakes";
import { createMemoryStore } from "@/src/adapters/memory/store";
import { findCandidates } from "@/src/application/findCandidates";
import type { PlaceSummary } from "@/src/ports/places";
import type { Store } from "@/src/ports/store";

const now = new Date("2026-12-27T13:00:00Z");

const place = (
  n: number,
  overrides: Partial<PlaceSummary> = {},
): PlaceSummary => ({
  placeId: `place-${n}`,
  name: `Secret Name ${n}`,
  phone: `011 15-2345-${String(1000 + n)}`,
  website: null,
  address: `Secret Street ${n}`,
  ...overrides,
});

describe("findCandidates", () => {
  let store: Store;
  beforeEach(() => {
    store = createMemoryStore();
  });

  const run = async (results: PlaceSummary[]) => {
    const target = await store.insertTarget({
      category: "bakery",
      zone: "Palermo",
    });
    const places = createFakePlaces(() => results);
    const found = await findCandidates(
      { store, places, clock: fixedClock(now) },
      target,
    );
    return { target, found };
  };

  it("stores new businesses with the normalized phone and offer", async () => {
    const { found } = await run([
      place(1),
      place(2, { website: "https://panaderia.com.ar" }),
    ]);
    expect(found.map((c) => c.business)).toEqual(await store.listBusinesses());
    expect(found[0].business).toMatchObject({
      placeId: "place-1",
      state: "NEW",
      offer: "LANDING",
      category: "bakery",
      zone: "Palermo",
      phone: "+5491123451001",
      siteData: null,
      handoff: false,
      contactedAt: null,
      createdAt: now,
    });
    expect(found[0].place.name).toBe("Secret Name 1");
    expect(found[1].business.offer).toBe("REDESIGN");
  });

  it("stores no name or address", async () => {
    await run([place(1)]);
    const stored = JSON.stringify(await store.listBusinesses());
    expect(stored).not.toContain("Secret");
  });

  it("skips known places", async () => {
    await run([place(1)]);
    const { found } = await run([
      place(1, { phone: "11 2222-3333" }),
      place(2),
    ]);
    expect(found.map((c) => c.business.placeId)).toEqual(["place-2"]);
  });

  it("skips opted-out numbers", async () => {
    await store.addOptOut({ phone: "+5491123451001", createdAt: now });
    const { found } = await run([place(1), place(2)]);
    expect(found.map((c) => c.business.placeId)).toEqual(["place-2"]);
  });

  it("skips places without a usable phone", async () => {
    const { found } = await run([
      place(1, { phone: null }),
      place(2, { phone: "0800 333 4444" }),
      place(3),
    ]);
    expect(found.map((c) => c.business.placeId)).toEqual(["place-3"]);
  });

  it("never stores the same number twice", async () => {
    const { found } = await run([
      place(1),
      place(2, { phone: "011 15-2345-1001" }),
    ]);
    expect(found).toHaveLength(1);
  });

  it("returns at most 10", async () => {
    const { found } = await run(
      Array.from({ length: 25 }, (_, i) => place(i + 1)),
    );
    expect(found).toHaveLength(10);
    expect(await store.listBusinesses()).toHaveLength(10);
  });

  it("updates the target's lastRunAt even with no results", async () => {
    const { target } = await run([]);
    expect((await store.getTarget(target.id))?.lastRunAt).toEqual(now);
  });
});

describe("findCandidates of a target with a location", () => {
  const zone = {
    placeId: "zone-1",
    label: "Palermo, CABA",
    center: { latitude: -34.58, longitude: -58.42 },
    viewport: {
      low: { latitude: -34.6, longitude: -58.45 },
      high: { latitude: -34.57, longitude: -58.39 },
    },
  };

  const searched = async (radiusKm: number | null, zones = [zone]) => {
    const store = createMemoryStore();
    const target = await store.insertTarget({
      category: "bakery",
      zone: "Palermo",
      zonePlaceId: zone.placeId,
      radiusKm,
    });
    const search = vi.fn(() => [place(1)]);
    const places = createFakePlaces(search, [], zones);
    await findCandidates({ store, places, clock: fixedClock(now) }, target);
    return { search, store };
  };

  it("searches only inside the zone when there is no radius", async () => {
    const { search } = await searched(null);
    expect(search).toHaveBeenCalledWith("bakery", "Palermo", {
      viewport: zone.viewport,
    });
  });

  it("searches only inside the radius around the zone", async () => {
    const { search } = await searched(5);
    expect(search).toHaveBeenCalledWith("bakery", "Palermo", {
      center: zone.center,
      radiusKm: 5,
    });
  });

  it("does not search wider when the location is gone", async () => {
    await expect(searched(5, [])).rejects.toThrow(
      /location of .Palermo. is no longer available/,
    );
  });
});

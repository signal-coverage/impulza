import { describe, expect, it, vi } from "vitest";
import { createFakePlaces } from "@/src/adapters/memory/fakes";
import { createPlaceDirectory } from "@/src/application/placeDirectory";
import type { PlacesClient, PlaceSummary } from "@/src/ports/places";

const place: PlaceSummary = {
  placeId: "p1",
  name: "La Espiga",
  phone: null,
  website: null,
  address: null,
};

function setup(details: () => Promise<PlaceSummary | null>) {
  let time = Date.parse("2026-12-27T12:00:00Z");
  const calls: string[] = [];
  const places: PlacesClient = {
    ...createFakePlaces(),
    details: async (id) => {
      calls.push(id);
      return details();
    },
  };
  const directory = createPlaceDirectory(
    places,
    { now: () => new Date(time) },
    1000,
  );
  return { calls, directory, advance: (ms: number) => (time += ms) };
}

describe("place directory", () => {
  it("fetches once within the time to live and again after it", async () => {
    const { calls, directory, advance } = setup(async () => place);
    expect(await directory.get("p1")).toEqual(place);
    advance(999);
    await directory.get("p1");
    expect(calls).toHaveLength(1);
    advance(2);
    await directory.get("p1");
    expect(calls).toHaveLength(2);
  });

  it("does not ask again for a place that does not exist until it expires", async () => {
    const { calls, directory, advance } = setup(async () => null);
    expect(await directory.get("p1")).toBeNull();
    expect(await directory.get("p1")).toBeNull();
    expect(calls).toHaveLength(1);
    advance(1001);
    await directory.get("p1");
    expect(calls).toHaveLength(2);
  });

  it("serves a remembered place without fetching", async () => {
    const { calls, directory } = setup(async () => null);
    directory.remember(place);
    expect(await directory.get("p1")).toEqual(place);
    expect(calls).toHaveLength(0);
  });

  it("peeks at what is cached without ever fetching", async () => {
    const { calls, directory, advance } = setup(async () => place);
    expect(directory.peek("p1")).toBeNull();
    await directory.get("p1");
    expect(directory.peek("p1")).toEqual(place);
    advance(1001);
    expect(directory.peek("p1")).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it("fetches once for lookups that overlap", async () => {
    const { calls, directory } = setup(async () => place);
    const both = await Promise.all([directory.get("p1"), directory.get("p1")]);
    expect(both).toEqual([place, place]);
    expect(calls).toHaveLength(1);
  });

  it("returns null and retries later when the lookup fails", async () => {
    const { calls, directory } = setup(async () => {
      throw new Error("quota");
    });
    expect(await directory.get("p1")).toBeNull();
    expect(await directory.get("p1")).toBeNull();
    expect(calls).toHaveLength(2);
  });
});

describe("the names of zones", () => {
  const zone = {
    placeId: "z1",
    label: "Palermo, CABA",
    center: { latitude: 0, longitude: 0 },
    viewport: {
      low: { latitude: 0, longitude: 0 },
      high: { latitude: 1, longitude: 1 },
    },
  };

  it("are kept only for a short time", async () => {
    let time = 0;
    const places = createFakePlaces(() => [], [], [zone]);
    const lookup = vi.spyOn(places, "zone");
    const directory = createPlaceDirectory(
      places,
      { now: () => new Date(time) },
      1000,
    );

    expect(await directory.zoneLabel("z1")).toBe("Palermo, CABA");
    await directory.zoneLabel("z1");
    expect(lookup).toHaveBeenCalledTimes(1);
    time = 1001;
    await directory.zoneLabel("z1");
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("are missing, not an error, when they cannot be read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const places = createFakePlaces();
    places.zone = async () => {
      throw new Error("quota");
    };
    const directory = createPlaceDirectory(places, { now: () => new Date(0) });
    expect(await directory.zoneLabel("z1")).toBeNull();
    vi.restoreAllMocks();
  });
});

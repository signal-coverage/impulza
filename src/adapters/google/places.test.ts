import { describe, expect, it } from "vitest";
import { createGooglePlaces } from "@/src/adapters/google/places";

interface Call {
  url: string;
  init: RequestInit;
}

function fakeFetch(...responses: Array<{ status?: number; body: unknown }>) {
  const calls: Call[] = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses[Math.min(calls.length, responses.length) - 1];
    return Response.json(next.body, { status: next.status ?? 200 });
  }) as typeof fetch;
  return { calls, fetchFn };
}

const apiPlace = (n: number) => ({
  id: `id-${n}`,
  displayName: { text: `Place ${n}` },
  formattedAddress: `Street ${n}`,
  internationalPhoneNumber: "+54 9 11 2345-6789",
  websiteUri: "https://example.com.ar",
});

const page = (from: number, token?: string) => ({
  body: {
    places: Array.from({ length: 20 }, (_, i) => apiPlace(from + i)),
    nextPageToken: token,
  },
});

describe("Google Places search", () => {
  it("sends a text search with key and field mask and maps fields", async () => {
    const { calls, fetchFn } = fakeFetch({
      body: { places: [apiPlace(1), { id: "id-2" }] },
    });
    const places = createGooglePlaces("key-1", fetchFn);

    const results = await places.search("panadería", "Palermo");

    expect(results).toEqual([
      {
        placeId: "id-1",
        name: "Place 1",
        phone: "+54 9 11 2345-6789",
        website: "https://example.com.ar",
        address: "Street 1",
      },
      {
        placeId: "id-2",
        name: "",
        phone: null,
        website: null,
        address: null,
      },
    ]);
    expect(calls[0].url).toBe(
      "https://places.googleapis.com/v1/places:searchText",
    );
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("X-Goog-Api-Key")).toBe("key-1");
    expect(headers.get("X-Goog-FieldMask")).toContain("places.websiteUri");
    expect(headers.get("X-Goog-FieldMask")).toContain("nextPageToken");
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({
      textQuery: "panadería en Palermo, Argentina",
      languageCode: "es",
      regionCode: "AR",
      pageSize: 20,
    });
  });

  it("follows nextPageToken up to 60 results", async () => {
    const { calls, fetchFn } = fakeFetch(
      page(0, "t1"),
      page(20, "t2"),
      page(40, "t3"),
      page(60),
    );
    const results = await createGooglePlaces("k", fetchFn).search("a", "b");

    expect(results).toHaveLength(60);
    expect(calls).toHaveLength(3);
    expect(JSON.parse(String(calls[1].init.body)).pageToken).toBe("t1");
  });

  it("returns an empty list when there are no places", async () => {
    const { fetchFn } = fakeFetch({ body: {} });
    expect(await createGooglePlaces("k", fetchFn).search("a", "b")).toEqual([]);
  });

  it("throws on a non-200 response", async () => {
    const { fetchFn } = fakeFetch({ status: 403, body: {} });
    await expect(
      createGooglePlaces("k", fetchFn).search("a", "b"),
    ).rejects.toThrow("403");
  });
});

describe("Google Places details", () => {
  it("fetches one place by id", async () => {
    const { calls, fetchFn } = fakeFetch({ body: apiPlace(7) });
    const place = await createGooglePlaces("k", fetchFn).details("id/7");

    expect(place).toMatchObject({ placeId: "id-7", name: "Place 7" });
    expect(calls[0].url).toBe(
      "https://places.googleapis.com/v1/places/id%2F7?languageCode=es&regionCode=AR",
    );
    const mask = new Headers(calls[0].init.headers).get("X-Goog-FieldMask");
    expect(mask).toContain("displayName");
    expect(mask).not.toContain("places.");
  });

  it("returns null for an unknown place and throws on other errors", async () => {
    const missing = fakeFetch({ status: 404, body: {} });
    expect(
      await createGooglePlaces("k", missing.fetchFn).details("x"),
    ).toBeNull();

    const broken = fakeFetch({ status: 500, body: {} });
    await expect(
      createGooglePlaces("k", broken.fetchFn).details("x"),
    ).rejects.toThrow("500");
  });
});

const center = { latitude: -34.6, longitude: -58.4 };
const viewport = {
  low: { latitude: -34.61, longitude: -58.45 },
  high: { latitude: -34.57, longitude: -58.39 },
};
const bodyOf = (call: Call) => JSON.parse(call.init.body as string);
const fieldsOf = (call: Call) =>
  new Headers(call.init.headers).get("X-Goog-FieldMask");

describe("Google Places search in an area", () => {
  it("restricts to the zone's rectangle, whatever the zone is named", async () => {
    const { calls, fetchFn } = fakeFetch({ body: { places: [apiPlace(1)] } });

    const results = await createGooglePlaces("k", fetchFn).search(
      "panadería",
      "my favourite corner",
      { viewport },
    );

    expect(results).toHaveLength(1);
    expect(bodyOf(calls[0])).toMatchObject({
      textQuery: "panadería",
      locationRestriction: { rectangle: viewport },
      regionCode: "AR",
    });
    expect(fieldsOf(calls[0])).not.toContain("places.location");
  });

  it("drops what is farther than the radius, even inside the rectangle", async () => {
    const at = (n: number, latitude: number, longitude: number) => ({
      ...apiPlace(n),
      location: { latitude, longitude },
    });
    const { calls, fetchFn } = fakeFetch({
      body: {
        places: [
          at(1, -34.6, -58.4),
          // 4.9 km north, inside.
          at(2, -34.556, -58.4),
          // A corner of the rectangle: about 6.7 km away.
          at(3, -34.557, -58.345),
          // Without a position it cannot be shown to be inside.
          apiPlace(4),
        ],
      },
    });

    const results = await createGooglePlaces("k", fetchFn).search(
      "panadería",
      "Palermo",
      { center, radiusKm: 5 },
    );

    expect(results.map((place) => place.placeId)).toEqual(["id-1", "id-2"]);
    expect(results[0]).not.toHaveProperty("location");
    expect(fieldsOf(calls[0])).toContain("places.location");
    const { low, high } = bodyOf(calls[0]).locationRestriction.rectangle;
    expect(low.latitude).toBeLessThan(center.latitude);
    expect(high.longitude).toBeGreaterThan(center.longitude);
  });

  it("asks for at most three pages when most are too far", async () => {
    const { calls, fetchFn } = fakeFetch(page(0, "next"));

    await createGooglePlaces("k", fetchFn).search("kiosco", "Palermo", {
      center,
      radiusKm: 2,
    });

    expect(calls).toHaveLength(3);
  });
});

describe("Google Places zones", () => {
  it("suggests Argentine regions, telling namesakes apart", async () => {
    const { calls, fetchFn } = fakeFetch({
      body: {
        suggestions: [
          {
            placePrediction: {
              placeId: "z1",
              structuredFormat: {
                mainText: { text: "San Martín" },
                secondaryText: { text: "Mendoza, Argentina" },
              },
            },
          },
          { placePrediction: { placeId: "z2", text: { text: "Lanús" } } },
        ],
      },
    });

    const found = await createGooglePlaces("k", fetchFn).suggestZones(
      "san mar",
      "token-1",
    );

    expect(found).toEqual([
      { placeId: "z1", name: "San Martín", detail: "Mendoza, Argentina" },
      { placeId: "z2", name: "Lanús", detail: "" },
    ]);
    expect(calls[0].url).toBe(
      "https://places.googleapis.com/v1/places:autocomplete",
    );
    expect(bodyOf(calls[0])).toEqual({
      input: "san mar",
      includedPrimaryTypes: ["(regions)"],
      includedRegionCodes: ["ar"],
      languageCode: "es",
      sessionToken: "token-1",
    });
    expect(fieldsOf(calls[0])).toBe(
      "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.text",
    );
  });

  it("suggests nothing when Google does", async () => {
    const { fetchFn } = fakeFetch({ body: {} });
    await expect(
      createGooglePlaces("k", fetchFn).suggestZones("zzz", "t"),
    ).resolves.toEqual([]);
  });

  it("reads where a zone is with Essentials fields only, ending the session", async () => {
    const { calls, fetchFn } = fakeFetch({
      body: {
        id: "z1",
        formattedAddress: "Palermo, CABA, Argentina",
        location: center,
        viewport,
      },
    });

    const zone = await createGooglePlaces("k", fetchFn).zone("z1", "token-1");

    expect(zone).toEqual({
      placeId: "z1",
      label: "Palermo, CABA, Argentina",
      center,
      viewport,
    });
    expect(calls[0].url).toBe(
      "https://places.googleapis.com/v1/places/z1?languageCode=es&regionCode=AR&sessionToken=token-1",
    );
    expect(fieldsOf(calls[0])).toBe("id,formattedAddress,location,viewport");
  });

  it("returns null for a zone Google no longer has", async () => {
    const { fetchFn } = fakeFetch({ status: 404, body: {} });
    await expect(
      createGooglePlaces("k", fetchFn).zone("gone"),
    ).resolves.toBeNull();
  });

  it.each(["suggestZones", "zone"] as const)(
    "fails %s on an error answer",
    async (method) => {
      const { fetchFn } = fakeFetch({ status: 403, body: {} });
      await expect(
        createGooglePlaces("k", fetchFn)[method]("a", "b"),
      ).rejects.toThrow("403");
    },
  );
});

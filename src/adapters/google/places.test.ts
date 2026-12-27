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

import type { PlacesClient, PlaceSummary } from "@/src/ports/places";

const BASE_URL = "https://places.googleapis.com/v1/places";
const PAGE_SIZE = 20;
const MAX_RESULTS = 60;
const TIMEOUT_MS = 15_000;
const FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "internationalPhoneNumber",
  "nationalPhoneNumber",
  "websiteUri",
];

interface ApiPlace {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  internationalPhoneNumber?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
}

const toSummary = (place: ApiPlace): PlaceSummary => ({
  placeId: place.id,
  name: place.displayName?.text ?? "",
  phone: place.internationalPhoneNumber ?? place.nationalPhoneNumber ?? null,
  website: place.websiteUri ?? null,
  address: place.formattedAddress ?? null,
});

export function createGooglePlaces(
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): PlacesClient {
  const request = (url: string, fieldMask: string, body?: object) =>
    fetchFn(url, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": fieldMask,
      },
      body: body && JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  return {
    async search(category, zone) {
      const fieldMask = [
        ...FIELDS.map((field) => `places.${field}`),
        "nextPageToken",
      ].join(",");
      const results: PlaceSummary[] = [];
      let pageToken: string | undefined;

      do {
        const response = await request(`${BASE_URL}:searchText`, fieldMask, {
          textQuery: `${category} en ${zone}, Argentina`,
          languageCode: "es",
          regionCode: "AR",
          pageSize: PAGE_SIZE,
          pageToken,
        });
        if (!response.ok) {
          throw new Error(`Google Places search failed: ${response.status}`);
        }
        const data: { places?: ApiPlace[]; nextPageToken?: string } =
          await response.json();
        results.push(...(data.places ?? []).map(toSummary));
        pageToken = data.nextPageToken;
      } while (pageToken && results.length < MAX_RESULTS);

      return results.slice(0, MAX_RESULTS);
    },

    async details(placeId) {
      const response = await request(
        `${BASE_URL}/${encodeURIComponent(placeId)}?languageCode=es&regionCode=AR`,
        FIELDS.join(","),
      );
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new Error(`Google Places details failed: ${response.status}`);
      }
      return toSummary(await response.json());
    },
  };
}

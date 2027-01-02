import { boxAround, distanceKm, type GeoPoint } from "@/src/domain/geo";
import type {
  PlacesClient,
  PlaceSummary,
  SearchArea,
  Zone,
} from "@/src/ports/places";

const BASE_URL = "https://places.googleapis.com/v1/places";
const PAGE_SIZE = 20;
const MAX_RESULTS = 60;
/** What MAX_RESULTS take, and what filtering by distance may not exceed. */
const MAX_PAGES = MAX_RESULTS / PAGE_SIZE;
const TIMEOUT_MS = 15_000;
const FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "internationalPhoneNumber",
  "nationalPhoneNumber",
  "websiteUri",
];
// Essentials only, the cheapest tier that says where a place is.
const ZONE_FIELDS = "id,formattedAddress,location,viewport";
const SUGGESTION_FIELDS = ["placeId", "structuredFormat", "text"]
  .map((field) => `suggestions.placePrediction.${field}`)
  .join(",");

interface ApiPlace {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  internationalPhoneNumber?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  location?: GeoPoint;
}

interface ApiPrediction {
  placeId: string;
  text?: { text?: string };
  structuredFormat?: {
    mainText?: { text?: string };
    secondaryText?: { text?: string };
  };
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
    async search(category, zone, area) {
      const radius = area && "radiusKm" in area ? area : null;
      const fieldMask = [
        ...FIELDS.map((field) => `places.${field}`),
        ...(radius ? ["places.location"] : []),
        "nextPageToken",
      ].join(",");
      // The rectangle holds the circle and more: distance decides.
      const within = ({ location }: ApiPlace) =>
        !radius ||
        (location !== undefined &&
          distanceKm(radius.center, location) <= radius.radiusKm);
      const results: PlaceSummary[] = [];
      let pageToken: string | undefined;
      let pages = 0;

      do {
        const response = await request(`${BASE_URL}:searchText`, fieldMask, {
          // With an area the zone's name would only add bias of its own.
          textQuery: area ? category : `${category} en ${zone}, Argentina`,
          locationRestriction: area && { rectangle: rectangleOf(area) },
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
        results.push(...(data.places ?? []).filter(within).map(toSummary));
        pageToken = data.nextPageToken;
        pages++;
      } while (pageToken && results.length < MAX_RESULTS && pages < MAX_PAGES);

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

    async suggestZones(input, sessionToken) {
      const response = await request(
        `${BASE_URL}:autocomplete`,
        SUGGESTION_FIELDS,
        {
          input,
          includedPrimaryTypes: ["(regions)"],
          includedRegionCodes: ["ar"],
          languageCode: "es",
          sessionToken,
        },
      );
      if (!response.ok) {
        throw new Error(`Google Places suggestions failed: ${response.status}`);
      }
      const data: {
        suggestions?: Array<{ placePrediction?: ApiPrediction }>;
      } = await response.json();
      return (data.suggestions ?? []).flatMap(({ placePrediction: found }) =>
        found
          ? [
              {
                placeId: found.placeId,
                name:
                  found.structuredFormat?.mainText?.text ??
                  found.text?.text ??
                  "",
                detail: found.structuredFormat?.secondaryText?.text ?? "",
              },
            ]
          : [],
      );
    },

    async zone(placeId, sessionToken) {
      const query = new URLSearchParams({
        languageCode: "es",
        regionCode: "AR",
        ...(sessionToken && { sessionToken }),
      });
      const response = await request(
        `${BASE_URL}/${encodeURIComponent(placeId)}?${query}`,
        ZONE_FIELDS,
      );
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new Error(`Google Places zone failed: ${response.status}`);
      }
      const data: {
        formattedAddress?: string;
        location: Zone["center"];
        viewport: Zone["viewport"];
      } = await response.json();
      return {
        placeId,
        label: data.formattedAddress ?? "",
        center: data.location,
        viewport: data.viewport,
      };
    },
  };
}

const rectangleOf = (area: SearchArea) =>
  "radiusKm" in area ? boxAround(area.center, area.radiusKm) : area.viewport;

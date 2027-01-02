import type { GeoBox, GeoPoint } from "@/src/domain/geo";

/** Places content: fetched when needed, never persisted. */
export interface PlaceSummary {
  placeId: string;
  name: string;
  phone: string | null;
  website: string | null;
  address: string | null;
}

/** A neighbourhood, town or province offered while one is typed. */
export interface ZoneSuggestion {
  placeId: string;
  name: string;
  /** What tells namesakes apart, e.g. the province. May be empty. */
  detail: string;
}

/** Where a zone is. Only its placeId may be stored. */
export interface Zone {
  placeId: string;
  label: string;
  center: GeoPoint;
  viewport: GeoBox;
}

/** Nothing outside it is returned. */
export type SearchArea =
  { viewport: GeoBox } | { center: GeoPoint; radiusKm: number };

export interface PlacesClient {
  /** Without an area the zone is only words in the search. */
  search(
    category: string,
    zone: string,
    area?: SearchArea,
  ): Promise<PlaceSummary[]>;
  details(placeId: string): Promise<PlaceSummary | null>;
  /** The calls of one `sessionToken` and its `zone` are billed together. */
  suggestZones(input: string, sessionToken: string): Promise<ZoneSuggestion[]>;
  zone(placeId: string, sessionToken?: string): Promise<Zone | null>;
}

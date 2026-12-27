/** Places content: fetched when needed, never persisted. */
export interface PlaceSummary {
  placeId: string;
  name: string;
  phone: string | null;
  website: string | null;
  address: string | null;
}

export interface PlacesClient {
  search(category: string, zone: string): Promise<PlaceSummary[]>;
  details(placeId: string): Promise<PlaceSummary | null>;
}

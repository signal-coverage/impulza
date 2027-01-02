import { offerFor } from "@/src/domain/offer";
import { normalizeArPhone } from "@/src/domain/phone";
import type { Business, SearchTarget } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type {
  PlacesClient,
  PlaceSummary,
  SearchArea,
} from "@/src/ports/places";
import type { Store } from "@/src/ports/store";

export const CANDIDATES_PER_RUN = 10;

export interface Candidate {
  business: Business;
  place: PlaceSummary;
}

/** Where the target may search. Never wider than what was chosen. */
async function areaOf(
  places: PlacesClient,
  { zone, zonePlaceId, radiusKm }: SearchTarget,
): Promise<SearchArea | undefined> {
  if (!zonePlaceId) return undefined;
  const found = await places.zone(zonePlaceId);
  if (!found) {
    throw new Error(
      `The location of “${zone}” is no longer available. Remove the target and add it again.`,
    );
  }
  return radiusKm
    ? { center: found.center, radiusKm }
    : { viewport: found.viewport };
}

/** Stores up to 10 new businesses of the target that can be messaged. */
export async function findCandidates(
  deps: { store: Store; places: PlacesClient; clock: Clock },
  target: SearchTarget,
): Promise<Candidate[]> {
  const { store, places, clock } = deps;
  const area = await areaOf(places, target);
  const results = await (area
    ? places.search(target.category, target.zone, area)
    : places.search(target.category, target.zone));
  const candidates: Candidate[] = [];

  for (const place of results) {
    if (candidates.length === CANDIDATES_PER_RUN) break;
    const phone = place.phone && normalizeArPhone(place.phone);
    if (!phone) continue;
    if (await store.isOptedOut(phone)) continue;
    // One number never gets two first messages, even under another listing.
    if (await store.findBusinessByPhone(phone)) continue;

    const business = await store.insertBusiness({
      placeId: place.placeId,
      state: "NEW",
      offer: offerFor(place.website),
      category: target.category,
      zone: target.zone,
      phone,
      siteData: null,
      handoff: false,
      contactedAt: null,
      createdAt: clock.now(),
    });
    if (business) candidates.push({ business, place });
  }

  await store.updateTarget(target.id, { lastRunAt: clock.now() });
  return candidates;
}

import { isInboundPlaceId } from "@/src/domain/inbound";
import type { Clock } from "@/src/ports/clock";
import { NotConfiguredError } from "@/src/ports/errors";
import type { PlacesClient, PlaceSummary } from "@/src/ports/places";

const TEN_MINUTES = 10 * 60_000;

/** Place content may not be stored, only kept in memory for a short time. */
export interface PlaceDirectory {
  /** Fetches the place, which is billed, unless it is cached. */
  get(placeId: string): Promise<PlaceSummary | null>;
  /** Only what is cached: never fetches. */
  peek(placeId: string): PlaceSummary | null;
  remember(place: PlaceSummary): void;
  /** The name of a zone with its province, or null when it cannot be read. */
  zoneLabel(placeId: string): Promise<string | null>;
}

export function createPlaceDirectory(
  places: PlacesClient,
  clock: Clock,
  ttlMs = TEN_MINUTES,
): PlaceDirectory {
  const cache = new Map<string, { place: PlaceSummary; expiresAt: number }>();
  // Places that returned nothing: asking again is billed too.
  const unknown = new Map<string, number>();
  const pending = new Map<string, Promise<PlaceSummary | null>>();

  const remember = (place: PlaceSummary) => {
    unknown.delete(place.placeId);
    cache.set(place.placeId, {
      place,
      expiresAt: clock.now().getTime() + ttlMs,
    });
  };

  const peek = (placeId: string) => {
    const cached = cache.get(placeId);
    if (cached && cached.expiresAt > clock.now().getTime()) return cached.place;
    cache.delete(placeId);
    return null;
  };

  const fetchPlace = async (placeId: string) => {
    try {
      const place = await places.details(placeId);
      if (place) remember(place);
      else unknown.set(placeId, clock.now().getTime() + ttlMs);
      return place;
    } catch (error) {
      // The panel still works without names; the lookup is retried later.
      // Without a key there is nothing to report: the panel says so.
      if (!(error instanceof NotConfiguredError)) {
        console.warn("Place lookup failed", error);
      }
      return null;
    }
  };

  const zones = new Map<string, { label: string; expiresAt: number }>();

  const zoneLabel = async (placeId: string) => {
    const cached = zones.get(placeId);
    if (cached && cached.expiresAt > clock.now().getTime()) return cached.label;
    zones.delete(placeId);
    try {
      const zone = await places.zone(placeId);
      if (!zone) return null;
      zones.set(placeId, {
        label: zone.label,
        expiresAt: clock.now().getTime() + ttlMs,
      });
      return zone.label;
    } catch (error) {
      if (!(error instanceof NotConfiguredError)) {
        console.warn("Zone lookup failed", error);
      }
      return null;
    }
  };

  return {
    remember,
    peek,
    zoneLabel,
    async get(placeId) {
      // There is no listing to ask for, and asking is billed.
      if (isInboundPlaceId(placeId)) return null;
      const cached = peek(placeId);
      if (cached) return cached;
      if ((unknown.get(placeId) ?? 0) > clock.now().getTime()) return null;
      let lookup = pending.get(placeId);
      if (!lookup) {
        lookup = fetchPlace(placeId).finally(() => pending.delete(placeId));
        pending.set(placeId, lookup);
      }
      return lookup;
    },
  };
}

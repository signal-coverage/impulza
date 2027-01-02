/** Positions on the earth, taken as a sphere: enough for a search radius. */
export interface GeoPoint {
  latitude: number;
  longitude: number;
}

/** A rectangle from its south-west to its north-east corner. */
export interface GeoBox {
  low: GeoPoint;
  high: GeoPoint;
}

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

export function distanceKm(from: GeoPoint, to: GeoPoint): number {
  const half = (degrees: number) => Math.sin(toRadians(degrees) / 2) ** 2;
  const a =
    half(to.latitude - from.latitude) +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      half(to.longitude - from.longitude);
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

/**
 * The smallest rectangle holding every point within `radiusKm` of `center`.
 * Not for circles crossing a pole or the antimeridian: Argentina has neither.
 */
export function boxAround(center: GeoPoint, radiusKm: number): GeoBox {
  const angle = radiusKm / EARTH_RADIUS_KM;
  const latitude = toDegrees(angle);
  const longitude = toDegrees(
    Math.asin(Math.sin(angle) / Math.cos(toRadians(center.latitude))),
  );
  return {
    low: {
      latitude: center.latitude - latitude,
      longitude: center.longitude - longitude,
    },
    high: {
      latitude: center.latitude + latitude,
      longitude: center.longitude + longitude,
    },
  };
}

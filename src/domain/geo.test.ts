import { describe, expect, it } from "vitest";
import { boxAround, distanceKm } from "@/src/domain/geo";

const obelisco = { latitude: -34.6037, longitude: -58.3816 };
const laPlata = { latitude: -34.9214, longitude: -57.9545 };

describe("distanceKm", () => {
  it("is the distance over the earth's surface", () => {
    expect(distanceKm(obelisco, obelisco)).toBe(0);
    expect(distanceKm(obelisco, laPlata)).toBeGreaterThan(52);
    expect(distanceKm(obelisco, laPlata)).toBeLessThan(54);
  });
});

describe("boxAround", () => {
  it("is the smallest rectangle holding the whole circle", () => {
    const { low, high } = boxAround(obelisco, 10);
    const edges = [
      { latitude: low.latitude, longitude: obelisco.longitude },
      { latitude: high.latitude, longitude: obelisco.longitude },
    ];
    for (const edge of edges) {
      expect(distanceKm(obelisco, edge)).toBeCloseTo(10, 3);
    }
    const east = { latitude: obelisco.latitude, longitude: high.longitude };
    const west = { latitude: obelisco.latitude, longitude: low.longitude };
    for (const edge of [east, west]) {
      expect(distanceKm(obelisco, edge)).toBeGreaterThanOrEqual(10);
      expect(distanceKm(obelisco, edge)).toBeLessThan(10.01);
    }
  });

  it("leaves its corners outside the circle", () => {
    const { high } = boxAround(obelisco, 10);
    expect(distanceKm(obelisco, high)).toBeGreaterThan(14);
  });
});

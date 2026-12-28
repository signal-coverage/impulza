import { describe, expect, it } from "vitest";
import { createDemo, demoSearch } from "@/src/adapters/memory/demo";
import { normalizeArPhone } from "@/src/domain/phone";
import { startOfArgentinaDay } from "@/src/domain/schedule";

const now = new Date("2026-12-27T15:00:00Z");

describe("demo data", () => {
  const { data, places } = createDemo(now);
  const businesses = data.businesses!;

  it("has businesses in every state", () => {
    expect(new Set(businesses.map((b) => b.state)).size).toBe(9);
  });

  it("can resolve the name of every business", () => {
    const ids = new Set(places.map((p) => p.placeId));
    expect(businesses.every((b) => ids.has(b.placeId))).toBe(true);
  });

  it("uses normalized, unique phones", () => {
    const phones = businesses.map((b) => b.phone!);
    expect(new Set(phones).size).toBe(phones.length);
    expect(phones.every((p) => normalizeArPhone(p) === p)).toBe(true);
  });

  it("has handoffs, paid orders, conversations and nothing in the future", () => {
    expect(businesses.some((b) => b.handoff)).toBe(true);
    expect(data.orders!.some((o) => o.status !== "PENDING")).toBe(true);
    expect(data.messages!.length).toBeGreaterThan(0);
    expect(data.messages!.every((m) => m.createdAt <= now)).toBe(true);
    expect(data.targets!.length).toBeGreaterThan(0);
  });

  it("has a live preview link to look at", () => {
    const [preview] = data.previews!;
    expect(preview.token).toBe("demo-preview");
    expect(preview.expiresAt > now).toBe(true);
    const owner = businesses.find((b) => b.id === preview.businessId);
    expect(owner?.state).toBe("PREVIEW_SENT");
  });

  it("has prices, so the sales flow can be walked", () => {
    expect(data.settings?.priceLandingArs).toBeGreaterThan(0);
    expect(data.settings?.priceRedesignArs).toBeGreaterThan(0);
  });

  it("has a preview behind every order", () => {
    const withPreview = new Set(data.previews!.map((p) => p.businessId));
    expect(data.orders!.every((o) => withPreview.has(o.businessId))).toBe(true);
  });

  it("addresses clients with voseo, never usted", () => {
    const text = [
      ...data.messages!.filter((m) => m.author === "AGENT").map((m) => m.body),
      ...data.previews!.map((p) => p.data.tagline),
    ].join("\n");
    expect(text).not.toMatch(/(^|\s)(usted|le|su|sus|quiere)(?=\s|[.,?!]|$)/im);
    expect(text).toContain("querés");
  });

  it("keeps today's contacts today just after midnight in Argentina", () => {
    const night = new Date("2026-12-27T04:00:00Z"); // 01:00 in Buenos Aires
    const { data: atNight } = createDemo(night);
    const today = atNight.businesses!.filter(
      (b) => b.contactedAt && b.contactedAt >= startOfArgentinaDay(night),
    );
    expect(today).toHaveLength(2);
    expect(atNight.messages!.every((m) => m.createdAt <= night)).toBe(true);
  });

  it("stays paused", () => {
    expect(data.settings?.paused).toBeUndefined();
  });
});

describe("demo search", () => {
  it("returns stable, distinct places per target with usable phones", () => {
    const palermo = demoSearch("bakery", "Palermo");
    expect(demoSearch("bakery", "Palermo")).toEqual(palermo);
    const all = [...palermo, ...demoSearch("gym", "Caballito")];
    expect(new Set(all.map((p) => p.placeId)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.phone)).size).toBe(all.length);
    expect(all.every((p) => normalizeArPhone(p.phone!))).toBe(true);
    expect(palermo.some((p) => p.website)).toBe(true);
    expect(palermo.some((p) => !p.website)).toBe(true);
  });
});

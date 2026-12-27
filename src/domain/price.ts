import type { Offer, Settings } from "@/src/domain/types";

export function priceFor(offer: Offer, settings: Settings): number | null {
  return offer === "LANDING"
    ? settings.priceLandingArs
    : settings.priceRedesignArs;
}

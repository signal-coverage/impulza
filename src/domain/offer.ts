import type { Offer } from "@/src/domain/types";

const SOCIAL_DOMAINS = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "fb.me",
  "wa.me",
  "whatsapp.com",
  "linktr.ee",
  "tiktok.com",
  "twitter.com",
  "x.com",
  "youtube.com",
];

function isSocialProfile(website: string): boolean {
  const url = website.includes("://") ? website : `https://${website}`;
  if (!URL.canParse(url)) return true;
  const host = new URL(url).hostname.toLowerCase();
  return SOCIAL_DOMAINS.some(
    (domain) => host === domain || host.endsWith(`.${domain}`),
  );
}

/** A social profile is not a website, so it gets the landing page offer. */
export function offerFor(website: string | null | undefined): Offer {
  if (!website?.trim()) return "LANDING";
  return isSocialProfile(website.trim()) ? "LANDING" : "REDESIGN";
}

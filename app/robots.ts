import type { MetadataRoute } from "next";

// The panel, its sign-in pages, the API and the downloads. Previews (/p/) stay
// open: their noindex header only works if a crawler may read it.
const PRIVATE = [
  "/dashboard",
  "/businesses",
  "/settings",
  "/sign-in",
  "/sign-up",
  "/setup",
  "/not-authorized",
  "/api/",
  "/d/",
];

export default function robots(): MetadataRoute.Robots {
  // A list of what is closed, not of what is open: some crawlers ignore the `$`
  // needed to allow "/" alone, and would be kept out of the landing page.
  return { rules: { userAgent: "*", allow: "/", disallow: PRIVATE } };
}

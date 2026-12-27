import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  // Previews stay crawlable so their noindex header can be read.
  return { rules: { userAgent: "*", allow: "/p/", disallow: "/" } };
}

import type { Metadata } from "next";
import { readEnv } from "@/src/server/env";
import { publicContact } from "@/src/server/publicContact";
import { SiteFrame } from "@/src/ui/site/SiteFrame";

// The pages anyone may read: no Clerk, no database, and prerendered, so a
// crawler gets the whole text. That means the PUBLIC_* variables are read when
// the app is built.

export const metadata: Metadata = {
  // The root layout keeps search engines out of everything else.
  robots: { index: true, follow: true },
  openGraph: { siteName: "Que te vean", locale: "es_AR", type: "website" },
};

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SiteFrame contact={publicContact(readEnv())}>{children}</SiteFrame>
  );
}

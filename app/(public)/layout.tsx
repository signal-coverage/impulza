import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { readEnv } from "@/src/server/env";
import { publicContact } from "@/src/server/publicContact";
import { SiteFrame } from "@/src/ui/site/SiteFrame";
import "./public.css";

// The pages anyone may read: no Clerk, no database, and prerendered, so a
// crawler gets the whole text. That means the PUBLIC_* variables are read when
// the app is built.

/** The headline face of the public pages; `--font-display` points at it. */
const display = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  // The headlines use it condensed.
  axes: ["wdth", "opsz"],
});

export const metadata: Metadata = {
  // The root layout keeps search engines out of everything else.
  robots: { index: true, follow: true },
  openGraph: { siteName: "Impulza", locale: "es_AR", type: "website" },
};

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={display.variable}>
      <SiteFrame contact={publicContact(readEnv())}>{children}</SiteFrame>
    </div>
  );
}

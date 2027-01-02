import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { LocatorSetup } from "@/src/application/locator-setup";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Impulza",
  description: "Sales CRM for local business websites",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-AR"
      data-theme="light"
      // Next turns smooth scrolling off while it changes routes.
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} light h-full antialiased`}
      // Browser extensions add attributes here before React loads.
      suppressHydrationWarning
    >
      <body className="min-h-full font-sans">
        {children}
        <LocatorSetup />
      </body>
    </html>
  );
}

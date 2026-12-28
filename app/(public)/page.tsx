import type { Metadata } from "next";
import { readEnv } from "@/src/server/env";
import { publicContact } from "@/src/server/publicContact";
import { Landing } from "@/src/ui/site/Landing";

export const metadata: Metadata = {
  title: "Impulza: páginas web para negocios locales",
  description:
    "Armamos o mejoramos la página web de tu negocio. Todo se charla por WhatsApp con Zoe, nuestra asistente virtual, y primero ves cómo queda, sin compromiso.",
};

export default function LandingPage() {
  return <Landing contact={publicContact(readEnv())} />;
}

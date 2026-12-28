import type { Metadata } from "next";
import { readEnv } from "@/src/server/env";
import { publicContact } from "@/src/server/publicContact";
import { PrivacyPolicy } from "@/src/ui/site/PrivacyPolicy";

export const metadata: Metadata = {
  title: "Política de privacidad | Que te vean",
  description:
    "Qué datos usa Que te vean, para qué, con quién se comparten y cómo pedir que se borren.",
};

export default function PrivacyPage() {
  return <PrivacyPolicy contact={publicContact(readEnv())} />;
}

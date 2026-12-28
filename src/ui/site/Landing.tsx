import type { PublicContact } from "@/src/server/publicContact";
import { Features } from "@/src/ui/site/landing/Features";
import { Hero } from "@/src/ui/site/landing/Hero";
import { HowItWorks } from "@/src/ui/site/landing/HowItWorks";
import { Messaged } from "@/src/ui/site/landing/Messaged";
import { Problems } from "@/src/ui/site/landing/Problems";
import { Values } from "@/src/ui/site/landing/Values";

export function Landing({ contact }: { contact: PublicContact }) {
  return (
    <>
      <Hero contact={contact} />
      <Problems />
      <Features />
      <HowItWorks />
      <Values />
      <Messaged />
    </>
  );
}

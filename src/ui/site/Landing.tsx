import type { PublicContact } from "@/src/server/publicContact";
import { Features } from "@/src/ui/site/landing/Features";
import { Hero } from "@/src/ui/site/landing/Hero";
import { HowItWorks } from "@/src/ui/site/landing/HowItWorks";
import { Messaged } from "@/src/ui/site/landing/Messaged";
import { Problems } from "@/src/ui/site/landing/Problems";
import { Showcase } from "@/src/ui/site/landing/Showcase";
import { Values } from "@/src/ui/site/landing/Values";
import { SECTION, TEXT_LINK } from "@/src/ui/site/styles";

export function Landing({ contact }: { contact: PublicContact }) {
  return (
    <>
      <Hero contact={contact} />
      <Problems />
      <Features />
      <HowItWorks />
      <Values />
      <Showcase />
      <Messaged />
      <p lang="en" className={`${SECTION} pt-12 text-xs text-soft`}>
        <a
          href="https://www.freepik.com"
          rel="noopener noreferrer"
          className={TEXT_LINK}
        >
          Imágenes de Freepik
        </a>
      </p>
    </>
  );
}

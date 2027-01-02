import type { PublicContact } from "@/src/server/publicContact";
import { Gallery } from "@/src/ui/site/landing/Gallery";
import { Hero } from "@/src/ui/site/landing/Hero";
import { HowItWorks } from "@/src/ui/site/landing/HowItWorks";
import { Included } from "@/src/ui/site/landing/Included";
import { Messaged } from "@/src/ui/site/landing/Messaged";
import { Problems } from "@/src/ui/site/landing/Problems";
import { Services } from "@/src/ui/site/landing/Services";
import { Showcase } from "@/src/ui/site/landing/Showcase";
import { Ticker } from "@/src/ui/site/landing/Ticker";
import { Values } from "@/src/ui/site/landing/Values";
import { ScrollMotion } from "@/src/ui/site/motion/ScrollMotion";
import { SECTION, TEXT_LINK } from "@/src/ui/site/styles";

export function Landing({ contact }: { contact: PublicContact }) {
  return (
    <>
      <Hero contact={contact} />
      <Problems />
      <Included />
      <Showcase />
      <Ticker />
      <Services />
      <HowItWorks clientsWrite={Boolean(contact.whatsapp)} />
      <Gallery />
      <Values />
      <Messaged />
      <div className="bg-ink pt-6 text-white/65">
        <p lang="en" className={`${SECTION} text-xs`}>
          <a
            href="https://www.freepik.com"
            rel="noopener noreferrer"
            className={TEXT_LINK}
          >
            Imágenes de Freepik
          </a>
        </p>
      </div>
      <ScrollMotion />
    </>
  );
}

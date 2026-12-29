import Image from "next/image";
import cake from "@/src/ui/site/photos/cake-on-orange.jpg";
import { HEADING, SECTION, TEXT_LINK } from "@/src/ui/site/styles";

/** One wide photo between the values and the answer to "who wrote to me?". */
export function Showcase() {
  return (
    <section className={`${SECTION} pt-24 md:pt-36`}>
      <div className="relative overflow-clip rounded-[2rem] bg-[#fe822a] md:aspect-[2400/837] md:rounded-[2.5rem]">
        <Image
          src={cake}
          alt="A smiling person in a yellow sweater holding a slice of layer cake against an orange background"
          lang="en"
          placeholder="blur"
          sizes="(min-width: 72rem) 70rem, (min-width: 48rem) 95vw, 190vw"
          className="photo-settle aspect-square w-full object-cover object-left md:absolute md:inset-0 md:aspect-auto md:h-full"
        />
        <div className="relative grid justify-items-start gap-4 p-6 md:absolute md:inset-y-0 md:right-0 md:w-1/2 md:content-center md:p-10">
          <p className={HEADING}>Lo que hacés merece verse.</p>
          <a href="#how-it-works" className={`font-medium ${TEXT_LINK}`}>
            Ver cómo funciona
          </a>
        </div>
      </div>
    </section>
  );
}

import Image from "next/image";
import { Display } from "@/src/ui/site/landing/Display";
import { PhoneSample } from "@/src/ui/site/PhoneSample";
import friends from "@/src/ui/site/photos/friends-lunch.jpg";
import { SECTION } from "@/src/ui/site/styles";

/** A full-width photo with the example page on top of it. */
export function Showcase() {
  return (
    <section className="relative isolate overflow-clip bg-ink text-white">
      <div
        data-parallax="frame"
        data-travel="110"
        className="absolute inset-0 -z-10 overflow-clip"
      >
        <Image
          src={friends}
          alt="Two friends raising glasses over lunch in a warmly lit restaurant"
          lang="en"
          placeholder="blur"
          sizes="(min-width: 48rem) 100vw, 250vw"
          className="parallax-image object-[70%_center]"
        />
      </div>
      <div aria-hidden className="shade absolute inset-0 -z-10" />
      <div
        className={`${SECTION} grid items-center gap-14 py-24 md:grid-cols-[1.2fr_1fr] md:py-32`}
      >
        <div>
          <Display lines={["Lo tuyo,", "en su", "celular"]} />
          <p data-reveal="up" className="mt-6 max-w-sm text-lg text-white/90">
            Tu cliente entra a tu página, toca el botón y te escribe. Elegí un
            rubro y mirá un ejemplo.
          </p>
          <p data-reveal="up" className="mt-7">
            <a
              href="#how-it-works"
              className="press inline-flex items-center rounded-xl bg-white px-5 py-3 text-sm font-medium text-ink"
            >
              Ver cómo funciona
            </a>
          </p>
        </div>
        <div data-reveal="zoom">
          <PhoneSample />
        </div>
      </div>
    </section>
  );
}

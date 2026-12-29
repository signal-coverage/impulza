import Image from "next/image";
import { Display } from "@/src/ui/site/landing/Display";
import { Marquee } from "@/src/ui/site/landing/Marquee";
import cafe from "@/src/ui/site/photos/cafe-phone-call.jpg";
import terrace from "@/src/ui/site/photos/coffee-terrace.jpg";
import drinks from "@/src/ui/site/photos/drinks-on-table.jpg";
import goodNews from "@/src/ui/site/photos/good-news-on-phone.jpg";
import shop from "@/src/ui/site/photos/grocery-shop.jpg";
import laptop from "@/src/ui/site/photos/laptop-at-bar.jpg";
import phoneAndCoffee from "@/src/ui/site/photos/phone-and-coffee.jpg";

const PHOTOS = [
  [terrace, "A person in a red top enjoying coffee in a café full of plants"],
  [drinks, "Iced drinks with straws and orange slices lined up on a table"],
  [shop, "A neighborhood grocery with jars, vegetables and people at work"],
  [
    phoneAndCoffee,
    "A person with a phone, a coffee and a laptop in a dim café",
  ],
  [goodNews, "A person celebrating while looking at a phone on orange"],
  [laptop, "A person working on a laptop at a bright café bar"],
  [cafe, "A person in a mustard cardigan talking on a phone by a window"],
] as const;

/** Photos going by, without end. */
export function Gallery() {
  return (
    <section className="overflow-clip pb-24 md:pb-32">
      <Display
        lines={["Lo que hacés", "merece verse."]}
        className="px-5 text-center"
      />
      <div data-reveal="up">
        <Marquee label="Fotos" seconds={45} className="mt-12">
          {(copy) =>
            PHOTOS.map(([photo, alt]) => (
              <li key={photo.src} className="tile">
                <Image
                  src={photo}
                  alt={copy ? "" : alt}
                  lang="en"
                  placeholder="blur"
                  sizes="(min-width: 48rem) 34rem, 95vw"
                  className="h-full w-full object-cover"
                />
              </li>
            ))
          }
        </Marquee>
      </div>
      {/* Stops every moving strip, with no script. */}
      <label className="mx-auto mt-8 flex w-fit cursor-pointer items-center gap-2 rounded-lg border border-ink/30 px-4 py-2 text-sm has-focus-visible:outline-2 motion-reduce:hidden">
        <input id="pause-motion" type="checkbox" className="accent-ink" />
        Pausar el movimiento
      </label>
    </section>
  );
}

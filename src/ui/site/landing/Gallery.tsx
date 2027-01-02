import Image from "next/image";
import { Display } from "@/src/ui/site/landing/Display";
import { Marquee } from "@/src/ui/site/landing/Marquee";
import smile from "@/src/ui/site/photos/menu-smile.jpg";
import burger from "@/src/ui/site/photos/burger-in-hand.jpg";
import shopping from "@/src/ui/site/photos/shopping-friends.jpg";
import peaches from "@/src/ui/site/photos/peaches-at-market.jpg";
import thumbs from "@/src/ui/site/photos/thumbs-up.jpg";
import menu from "@/src/ui/site/photos/menu-at-table.jpg";
import fruit from "@/src/ui/site/photos/fruit-check.jpg";

const PHOTOS = [
  [smile, "A smiling person holding a drinks menu at a wooden café table"],
  [burger, "A hand holding a burger over a plate of fries"],
  [
    shopping,
    "Two smiling friends walking with shopping bags and a takeaway coffee",
  ],
  [peaches, "A shopper choosing peaches at a fruit stall"],
  [
    thumbs,
    "A delighted person in a lilac hoodie giving two thumbs up on orange",
  ],
  [menu, "A person reading a printed menu at a café table"],
  [fruit, "A bearded person in a beige shirt checking a lemon at a grocery"],
] as const;

/** Photos going by, without end. */
export function Gallery() {
  return (
    <section className="overflow-clip pb-24 md:pb-32">
      <Display
        lines={["Lo que hacés", "merece verse."]}
        className="px-5 text-center"
      />
      <div data-reveal="up" data-load-ahead>
        <Marquee label="Fotos" seconds={45} className="mt-12">
          {(copy) =>
            PHOTOS.map(([photo, alt]) => (
              <li key={photo.src} className="tile">
                <Image
                  src={photo}
                  alt={copy ? "" : alt}
                  lang="en"
                  placeholder="blur"
                  // As wide as `.tile`.
                  sizes="min(70vw, 19rem)"
                  className="h-full w-full object-cover"
                />
              </li>
            ))
          }
        </Marquee>
      </div>
    </section>
  );
}

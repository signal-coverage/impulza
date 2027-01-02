import Image, { type StaticImageData } from "next/image";
import { Display, order } from "@/src/ui/site/landing/Display";
import { LineIcon, type IconName } from "@/src/ui/site/landing/Icons";
import bakery from "@/src/ui/site/photos/bakery-sale.jpg";
import terrace from "@/src/ui/site/photos/coffee-terrace.jpg";
import drinks from "@/src/ui/site/photos/drinks-on-table.jpg";
import shop from "@/src/ui/site/photos/grocery-shop.jpg";
import phoneAndCoffee from "@/src/ui/site/photos/phone-and-coffee.jpg";
import { SECTION } from "@/src/ui/site/styles";

// `area` places each photo (public.css); `travel` is how far it drifts.
const COLLAGE: {
  area: string;
  photo: StaticImageData;
  alt: string;
  travel: number;
  sizes: string;
}[] = [
  {
    area: "tall",
    photo: phoneAndCoffee,
    alt: "A person with glasses talking on a phone while holding a cup of coffee beside a laptop",
    travel: 70,
    sizes: "(min-width: 48rem) 22vw, 45vw",
  },
  {
    area: "wide",
    photo: shop,
    alt: "A shopper filling a paper bag with vegetables at a neighborhood grocery while two people work at the counter",
    travel: 25,
    sizes: "(min-width: 48rem) 48vw, 95vw",
  },
  {
    area: "top",
    photo: drinks,
    alt: "Tall glasses of iced drinks with orange slices on a café table",
    travel: 90,
    sizes: "(min-width: 48rem) 22vw, 45vw",
  },
  {
    area: "side",
    photo: terrace,
    alt: "A person in a red top holding a white coffee cup in a café full of plants",
    travel: 45,
    sizes: "(min-width: 48rem) 22vw, 45vw",
  },
  {
    area: "low",
    photo: bakery,
    alt: "A person handing bread across a bakery counter to another person in an apron",
    // Close to the wide photo above it: more would drift them into each other.
    travel: 20,
    sizes: "(min-width: 48rem) 48vw, 95vw",
  },
];

const PROBLEMS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "chat",
    title: "Te preguntan siempre lo mismo",
    text: "Horarios, dirección, si hacés tal cosa. Cada respuesta es un rato que no estás atendiendo.",
  },
  {
    icon: "phone",
    title: "Tu página no se lee en el celular",
    text: "Con letras chiquitas y botones difíciles de tocar, cuesta leerte y cuesta escribirte.",
  },
  {
    icon: "pin",
    title: "Tu ficha del mapa no cuenta todo",
    text: "Se ven el nombre y la dirección. Lo que hacés, y cómo lo hacés, queda afuera.",
  },
];

export function Problems() {
  return (
    <section className={`${SECTION} py-24 md:py-36`}>
      <Display
        lines={["Tu negocio funciona.", "En internet todavía", "no se nota."]}
        className="text-center"
      />

      <ul className="collage mt-12 md:mt-16">
        {COLLAGE.map(({ area, photo, alt, travel, sizes }, index) => (
          <li key={area} className={`collage-${area}`}>
            <div
              data-parallax="float"
              data-travel={travel}
              className="drift h-full"
            >
              <div
                data-reveal="curtain"
                style={order(index % 3)}
                className="h-full"
              >
                <div className="zoom h-full overflow-clip rounded-lg">
                  <Image
                    src={photo}
                    alt={alt}
                    lang="en"
                    placeholder="blur"
                    sizes={sizes}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <ul className="mt-20 grid gap-10 md:mt-32 md:grid-cols-[1.4fr_1fr_1fr] md:gap-8">
        {PROBLEMS.map(({ icon, title, text }, index) => (
          <li key={title} style={order(index)}>
            <LineIcon name={icon} className="mb-4 size-14" />
            <span data-reveal="rule" className="rule" />
            <div data-reveal="up" style={order(index)}>
              <h3 className="display mt-4 text-3xl md:text-4xl">{title}</h3>
              <p className="mt-3 max-w-sm text-soft">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

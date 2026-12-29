import Image from "next/image";
import shop from "@/src/ui/site/photos/grocery-shop.jpg";
import { HEADING, SECTION } from "@/src/ui/site/styles";

/** Questions that pile up on a business's phone. */
function Questions() {
  return (
    <div className="grid w-full content-center gap-2 px-6 text-sm">
      {["¿A qué hora abren?", "¿Dónde quedan?", "¿Hacen envíos?"].map(
        (question, index) => (
          <p
            key={question}
            className="question-bubble w-fit rounded-2xl rounded-bl-md bg-white px-4 py-2 shadow-[0_8px_20px_-14px_rgb(0_0_0/0.4)]"
            style={{ marginLeft: `${index * 1.75}rem` }}
          >
            {question}
          </p>
        ),
      )}
    </div>
  );
}

/** A desktop page squeezed into a phone. */
function Squeezed() {
  return (
    <div className="h-full w-32 translate-y-8 self-center rounded-t-3xl border-8 border-b-0 border-ink bg-white p-2">
      <div className="h-2 w-[140%] bg-ink/70" />
      <div className="mt-2 grid w-[140%] grid-cols-3 gap-1">
        {Array.from({ length: 27 }, (_, index) => (
          <span key={index} className="h-1 bg-ink/25" />
        ))}
      </div>
      <div className="mt-2 h-10 w-[140%] bg-ink/10" />
      <div className="mt-2 flex w-[140%] gap-1">
        <span className="h-1.5 w-4 bg-impulse" />
        <span className="h-1.5 w-4 bg-impulse" />
        <span className="h-1.5 w-4 bg-impulse" />
      </div>
    </div>
  );
}

/** A map listing with little more than a name. */
function Listing() {
  return (
    <div className="relative grid h-full w-full place-items-center">
      <div className="map-grid absolute inset-0" />
      <div className="relative grid w-44 gap-2 rounded-2xl bg-white p-4 shadow-[0_14px_30px_-18px_rgb(0_0_0/0.45)]">
        <span className="map-pin absolute -top-4 left-4 size-7 rotate-45 rounded-full rounded-br-none bg-impulse" />
        <span className="mt-3 h-3 w-28 rounded-full bg-ink" />
        <span className="h-2 w-36 rounded-full bg-ink/20" />
        <span className="mt-2 h-8 rounded-lg border border-dashed border-ink/30" />
        <span className="h-8 rounded-lg border border-dashed border-ink/30" />
      </div>
    </div>
  );
}

const PROBLEMS = [
  {
    title: "Te preguntan siempre lo mismo",
    text: "Horarios, dirección, si hacés tal cosa. Cada respuesta es un rato que no estás atendiendo.",
    Art: Questions,
  },
  {
    title: "Tu página no se lee en el celular",
    text: "Con letras chiquitas y botones difíciles de tocar, cuesta leerte y cuesta escribirte.",
    Art: Squeezed,
  },
  {
    title: "Tu ficha del mapa no cuenta todo",
    text: "Se ven el nombre y la dirección. Lo que hacés, y cómo lo hacés, queda afuera.",
    Art: Listing,
  },
];

export function Problems() {
  return (
    <section className={`${SECTION} pt-24 md:pt-36`}>
      <h2 className={`${HEADING} mx-auto max-w-4xl text-center`}>
        Tu negocio funciona. En internet todavía no se nota.
      </h2>
      <div className="mt-12 overflow-clip rounded-3xl bg-mist md:mt-16 md:rounded-[2.5rem]">
        <Image
          src={shop}
          alt="A shopper filling a paper bag with vegetables at a neighborhood grocery while two people work at the counter"
          lang="en"
          placeholder="blur"
          sizes="(min-width: 72rem) 70rem, 95vw"
          className="photo-settle aspect-[4/3] w-full object-cover object-[65%_center] md:aspect-[21/9]"
        />
      </div>
      <ul className="mt-8 grid gap-8 md:mt-5 md:grid-cols-3 md:gap-5">
        {PROBLEMS.map(({ title, text, Art }) => (
          <li key={title}>
            <div
              aria-hidden
              className="flex h-56 justify-center overflow-clip rounded-3xl bg-mist"
            >
              <Art />
            </div>
            <h3 className="mt-5 text-lg font-semibold">{title}</h3>
            <p className="mt-1 text-soft">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

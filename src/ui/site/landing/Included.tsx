import { MAX_PHOTOS } from "@/src/application/clientPhotos";
import { Display, order } from "@/src/ui/site/landing/Display";
import { Strip } from "@/src/ui/site/landing/Strip";
import { SECTION } from "@/src/ui/site/styles";

const COLLECTED = [
  "Nombre",
  "Servicios",
  "Horarios",
  "Dirección",
  `Hasta ${MAX_PHOTOS} fotos`,
];

/** A page with its parts, drawn with blocks. */
function PageArt() {
  return (
    <div aria-hidden className="art bg-[#eadfce]">
      <div className="art-object w-3/4 rounded-t-2xl bg-white p-4 pb-10 shadow-xl">
        <span className="block h-16 rounded-lg bg-impulse" />
        <span className="mt-3 block h-3 w-2/3 rounded-full bg-ink" />
        {[0, 1, 2].map((row) => (
          <span
            key={row}
            className="mt-2 block rounded border-l-4 border-impulse bg-paper py-3"
          />
        ))}
      </div>
    </div>
  );
}

/** The one button a visitor of the client's page presses. */
function ButtonArt() {
  return (
    <div aria-hidden className="art place-items-center bg-impulse">
      <div className="art-object relative">
        <span className="ping absolute inset-0 rounded-full bg-white/60" />
        <span className="relative block rounded-full bg-ink px-6 py-4 text-sm font-semibold text-white shadow-xl">
          Escribinos por WhatsApp
        </span>
      </div>
    </div>
  );
}

function PhoneArt() {
  return (
    <div aria-hidden className="art bg-ink">
      <div className="art-object w-3/5 rounded-t-[2rem] border-8 border-b-0 border-white/20 bg-white p-4 pb-8">
        <span className="block h-20 rounded-2xl bg-impulse" />
        <span className="mt-3 block h-3 w-3/4 rounded-full bg-ink" />
        <span className="mt-2 block h-2 rounded-full bg-ink/20" />
        <span className="mt-4 block h-10 rounded-full bg-ink" />
        <span className="mt-3 block h-14 rounded-2xl bg-mist" />
      </div>
    </div>
  );
}

function PhotosArt() {
  return (
    <div aria-hidden className="art place-items-center bg-[#f2c48d]">
      <div className="art-object relative h-44 w-40">
        {["-rotate-12 -translate-x-6", "rotate-6 translate-x-6", ""].map(
          (turn, index) => (
            <span
              key={turn}
              className={`fan absolute inset-0 block rounded-md bg-white p-2 pb-8 shadow-lg ${turn}`}
              style={order(index)}
            >
              <span
                className={`block h-full rounded ${["bg-ember", "bg-ink", "bg-impulse"][index]}`}
              />
            </span>
          ),
        )}
      </div>
    </div>
  );
}

/** What Zoe gathers from the chat, ticked off. */
function GatheredArt() {
  return (
    <div className="art place-items-center bg-[#dfe2d6] px-5">
      <ul
        aria-label="Lo que le contás a Zoe"
        className="art-object grid w-full gap-2"
      >
        {COLLECTED.map((item) => (
          <li
            key={item}
            className="flex items-center justify-between rounded-lg bg-white px-4 py-2.5 text-sm font-medium shadow-sm"
          >
            {item}
            <span aria-hidden className="size-3.5 rounded-full bg-impulse" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ZipArt() {
  return (
    <div aria-hidden className="art place-items-center bg-[#d9481a]">
      <div className="art-object relative h-48 w-36 rounded-xl bg-white shadow-xl">
        <span className="absolute inset-y-0 left-1/2 w-4 -translate-x-1/2 bg-[repeating-linear-gradient(#1b1b1b_0_8px,transparent_8px_16px)]" />
        <span className="absolute -right-4 bottom-5 rounded-md bg-ink px-4 py-2 font-display text-xl font-extrabold text-white">
          ZIP
        </span>
      </div>
    </div>
  );
}

const CARDS = [
  {
    title: "Lo que hacés, a la vista",
    text: "Tu nombre, tus servicios, tus horarios, tu dirección y tus fotos.",
    Art: PageArt,
  },
  {
    title: "Un botón para escribirte",
    text: "Quien entra a tu página te manda un WhatsApp de un toque.",
    Art: ButtonArt,
  },
  {
    title: "Se ve bien en el celular",
    text: "Letras que se leen y botones que se pueden tocar.",
    Art: PhoneArt,
  },
  {
    title: "Con tus fotos",
    text: `Nos mandás hasta ${MAX_PHOTOS} y van en tu página.`,
    Art: PhotosArt,
  },
  {
    title: "Sin formularios",
    text: "Se lo contás a Zoe por WhatsApp.",
    Art: GatheredArt,
  },
  {
    title: "Los archivos son tuyos",
    text: "Los bajás en un ZIP y los guardás donde quieras.",
    Art: ZipArt,
  },
];

export function Included() {
  return (
    <section id="included" className="anchor overflow-clip py-24 md:py-32">
      <div className={`${SECTION} text-center`}>
        <Display lines={["Tu página,", "sin complicarte"]} />
        <p data-reveal="up" className="mx-auto mt-5 max-w-md text-soft">
          Una página para mostrar lo que hacés y que te contacten.
        </p>
      </div>
      <div className="mt-12">
        <Strip label="Qué incluye tu página">
          {CARDS.map(({ title, text, Art }, index) => (
            <li
              key={title}
              data-reveal="right"
              style={order(index)}
              className="strip-item"
            >
              <article className="lift">
                <Art />
                <h3 className="display mt-4 border-t border-ink/25 pt-4 text-3xl">
                  {title}
                </h3>
                <p className="mt-2 text-sm text-soft">{text}</p>
              </article>
            </li>
          ))}
        </Strip>
      </div>
    </section>
  );
}

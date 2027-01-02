import {
  CardContent,
  CardDescription,
  CardRoot,
  CardTitle,
} from "@heroui/react";
import { MAX_PHOTOS } from "@/src/application/clientPhotos";
import { Display, order } from "@/src/ui/site/landing/Display";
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

// In the order a client goes through them: the cards are numbered.
const CARDS = [
  {
    title: "Sin formularios",
    text: "Se lo contás a Zoe por WhatsApp.",
    Art: GatheredArt,
  },
  {
    title: "Con tus fotos",
    text: `Nos mandás hasta ${MAX_PHOTOS} y van en tu página.`,
    Art: PhotosArt,
  },
  {
    title: "Lo que hacés, a la vista",
    text: "Tu nombre, tus servicios, tus horarios, tu dirección y tus fotos.",
    Art: PageArt,
  },
  {
    title: "Se ve bien en el celular",
    text: "Letras que se leen y botones que se pueden tocar.",
    Art: PhoneArt,
  },
  {
    title: "Un botón para escribirte",
    text: "Quien entra a tu página te manda un WhatsApp de un toque.",
    Art: ButtonArt,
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
      <ol
        aria-label="Qué incluye tu página"
        className={`${SECTION} mt-14 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3`}
      >
        {CARDS.map(({ title, text, Art }, index) => (
          <li key={title} data-step data-reveal="up" style={order(index % 3)}>
            <CardRoot variant="transparent" className="lift h-full gap-0 p-0">
              <Art />
              <CardContent className="mt-4 border-t border-ink/25 pt-4">
                <div className="flex items-center gap-3">
                  <span aria-hidden data-number className="card-number">
                    {index + 1}
                  </span>
                  <CardTitle className="display text-3xl">{title}</CardTitle>
                </div>
                <CardDescription className="mt-2 text-sm text-soft">
                  {text}
                </CardDescription>
              </CardContent>
            </CardRoot>
          </li>
        ))}
      </ol>
    </section>
  );
}

import Image from "next/image";
import { MAX_PHOTOS } from "@/src/application/clientPhotos";
import cafe from "@/src/ui/site/photos/cafe-phone-call.jpg";
import { HEADING, SECTION } from "@/src/ui/site/styles";

const INCLUDED = [
  [
    "Lo que hacés, a la vista",
    "Tu nombre, tus servicios, tus horarios, tu dirección y tus fotos.",
  ],
  [
    "Un botón para escribirte",
    "Quien entra a tu página te manda un WhatsApp de un toque.",
  ],
  [
    "Los archivos son tuyos",
    "Los bajás en un ZIP y los guardás donde quieras.",
  ],
];

const NOT_INCLUDED = [
  "El alojamiento: publicar los archivos en internet no está incluido.",
  "El dominio, o sea la dirección propia (tunegocio.com.ar).",
  "Una tienda online: es una página para mostrar lo que hacés y que te contacten.",
];

const COLLECTED = [
  "Nombre",
  "Servicios",
  "Horarios",
  "Dirección",
  `Hasta ${MAX_PHOTOS} fotos`,
];

/** What Zoe gathers from the chat, ticked off. */
function Gathered() {
  return (
    <div className="grid content-between gap-6 rounded-3xl bg-mist p-6">
      <div className="overflow-clip rounded-2xl">
        <Image
          src={cafe}
          alt="A person smiling during a phone call at a café table with a laptop"
          lang="en"
          placeholder="blur"
          sizes="(min-width: 64rem) 20rem, (min-width: 48rem) 45vw, 85vw"
          className="photo-settle aspect-[4/3] w-full object-cover object-[35%_center]"
        />
      </div>
      <ul aria-label="Lo que le contás a Zoe" className="grid gap-2">
        {COLLECTED.map((item) => (
          <li
            key={item}
            className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-medium"
          >
            {item}
            <span aria-hidden className="size-4 rounded-full bg-impulse" />
          </li>
        ))}
      </ul>
      <p className="font-medium">
        Sin formularios: se lo contás a Zoe por WhatsApp.
      </p>
    </div>
  );
}

/** A finished page on a phone, drawn with blocks. */
function Phone() {
  return (
    <div className="flex flex-col justify-between gap-6 overflow-hidden rounded-3xl bg-ink px-6 pt-8 text-white">
      <p className="font-display text-3xl leading-tight font-semibold tracking-tight">
        Se ve bien en el celular
      </p>
      <div
        aria-hidden
        className="mx-auto grid w-full max-w-56 grow content-start gap-3 rounded-t-[2rem] border-8 border-b-0 border-white/15 bg-white p-4 pb-8"
      >
        <span className="h-24 rounded-2xl bg-impulse" />
        <span className="h-3 w-3/4 rounded-full bg-ink" />
        <span className="h-2 rounded-full bg-ink/20" />
        <span className="h-2 w-5/6 rounded-full bg-ink/20" />
        <span className="mt-2 h-10 rounded-full bg-ink" />
        <span className="mt-3 h-14 rounded-2xl bg-mist" />
        <span className="h-14 rounded-2xl bg-mist" />
      </div>
    </div>
  );
}

export function Features() {
  return (
    <section id="included" className={`${SECTION} pt-24 md:pt-36`}>
      <h2 className={`${HEADING} max-w-2xl`}>Tu página, sin complicarte</h2>
      <div className="mt-10 grid gap-5 md:mt-14 md:grid-cols-2 lg:grid-cols-[1fr_1fr_1.1fr]">
        <Gathered />
        <Phone />
        <ul className="grid content-start gap-8 py-2 md:col-span-2 md:grid-cols-3 lg:col-span-1 lg:grid-cols-1 lg:pl-5">
          {INCLUDED.map(([title, text]) => (
            <li key={title}>
              <h3 className="font-display text-2xl font-semibold tracking-tight">
                {title}
              </h3>
              <p className="mt-2 text-soft">{text}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-12 rounded-3xl border border-line p-6 md:p-8">
        <h3 className="font-display text-2xl font-semibold tracking-tight">
          Qué no incluye
        </h3>
        <ul className="mt-4 grid gap-4 text-soft md:grid-cols-3 md:gap-8">
          {NOT_INCLUDED.map((item) => (
            <li key={item} className="border-t border-line pt-4">
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

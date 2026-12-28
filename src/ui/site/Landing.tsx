import Link from "next/link";
import { PREVIEW_DAYS } from "@/src/application/createPreview";
import type { PublicContact } from "@/src/server/publicContact";
import { PhoneSample } from "@/src/ui/site/PhoneSample";

// The order in which things really happen, hence the numbers.
const STEPS = [
  [
    "Te escribimos por WhatsApp",
    "Encontramos tu negocio en la ficha pública de Google Maps y te preguntamos si querés ver una primera idea.",
  ],
  [
    "Nos contás de tu negocio",
    "El nombre, lo que hacés, los horarios, la dirección y, si querés, algunas fotos.",
  ],
  [
    "Mirás la propuesta",
    `Te mandamos un enlace privado con la muestra de tu página y pedís los cambios que quieras. El enlace dura ${PREVIEW_DAYS} días.`,
  ],
  [
    "Si te gusta, pagás",
    "Un solo pago, por Mercado Pago. Ves el monto antes de pagar.",
  ],
  [
    "Descargás tu sitio",
    "Cuando se acredita el pago, te mandamos un enlace privado para bajar los archivos de tu página en un ZIP.",
  ],
];

const INCLUDED = [
  "Una página con tu nombre, tus servicios, tus horarios, tu dirección y tus fotos.",
  "Un botón para que te escriban por WhatsApp.",
  "Un diseño que se ve bien en el celular.",
  "Los archivos de la página, para que los guardes.",
];

const NOT_INCLUDED = [
  "El alojamiento: publicar los archivos en internet no está incluido.",
  "El dominio, o sea la dirección propia (tunegocio.com.ar).",
  "Una tienda online: es una página para mostrar lo que hacés y que te contacten.",
];

function List({ items }: { items: string[] }) {
  return (
    <ul className="mt-5 grid">
      {items.map((item) => (
        <li key={item} className="border-t border-line py-3">
          {item}
        </li>
      ))}
    </ul>
  );
}

const PRIMARY =
  "rounded-lg bg-ink px-5 py-3 text-sm font-medium text-white hover:bg-ink/85";

export function Landing({ contact }: { contact: PublicContact }) {
  return (
    <>
      <section className="mx-auto grid max-w-5xl items-center gap-14 px-5 py-14 md:grid-cols-[1.15fr_1fr] md:py-20">
        <div>
          <h1 className="text-[clamp(2.5rem,6.5vw,4.25rem)] leading-[1.02] font-semibold tracking-[-0.035em] text-balance">
            Una página web para que vean tu negocio
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-soft">
            Somos Que te vean. Armamos la página de tu negocio, o mejoramos la
            que ya tenés, y todo se charla por WhatsApp. Primero mirás cómo
            queda, sin compromiso.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <a href="#how-it-works" className={PRIMARY}>
              Ver cómo funciona
            </a>
            {contact.email && (
              <a
                href={`mailto:${contact.email}`}
                className="text-sm font-medium underline underline-offset-4 hover:no-underline"
              >
                Escribinos por correo
              </a>
            )}
          </div>
        </div>
        <PhoneSample />
      </section>

      <section
        id="how-it-works"
        aria-labelledby="how-it-works-title"
        className="border-t border-line bg-paper"
      >
        <div className="mx-auto grid max-w-5xl gap-8 px-5 py-14 md:grid-cols-[1fr_1.8fr] md:py-20">
          <h2
            id="how-it-works-title"
            className="text-3xl font-semibold tracking-tight"
          >
            Cómo funciona
          </h2>
          <ol className="grid">
            {STEPS.map(([title, text], index) => (
              <li
                key={title}
                className="grid grid-cols-[3rem_1fr] gap-x-2 border-t border-ink/15 py-5 first:border-t-0 first:pt-0"
              >
                <span
                  aria-hidden
                  className="text-3xl leading-none font-semibold tabular-nums"
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-1 max-w-xl text-soft">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl gap-12 px-5 py-14 md:grid-cols-2 md:py-20">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Qué recibís</h2>
          <List items={INCLUDED} />
        </div>
        <div className="text-soft">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Qué no incluye
          </h2>
          <List items={NOT_INCLUDED} />
        </div>
      </section>

      <section aria-labelledby="messaged-title" className="bg-ink text-white">
        <div className="mx-auto grid max-w-5xl gap-8 px-5 py-14 md:grid-cols-[1fr_1.8fr] md:py-16">
          <h2
            id="messaged-title"
            className="text-3xl font-semibold tracking-tight text-balance"
          >
            ¿Te llegó un mensaje nuestro?
          </h2>
          <div className="grid max-w-xl gap-4 text-white/80">
            <p>
              Sacamos tu número de la ficha pública de tu negocio en Google
              Maps. Las respuestas las puede escribir un asistente con
              inteligencia artificial, y a veces contesta una persona.
            </p>
            <p>
              Si no querés que te escribamos más, respondé solamente{" "}
              <strong className="font-semibold text-white">BAJA</strong>.
            </p>
            <p className="flex flex-wrap gap-x-6 gap-y-2 text-white">
              <Link
                href="/privacy"
                className="underline underline-offset-4 hover:no-underline"
              >
                Qué hacemos con tus datos
              </Link>
              <Link
                href="/privacy#data-deletion"
                className="underline underline-offset-4 hover:no-underline"
              >
                Pedir que los borremos
              </Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

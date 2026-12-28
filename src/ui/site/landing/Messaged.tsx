import Link from "next/link";
import { HEADING, SECTION, TEXT_LINK } from "@/src/ui/site/styles";

/** For whoever got our first message and came to see who we are. */
export function Messaged() {
  return (
    <section
      aria-labelledby="messaged-title"
      className={`${SECTION} pt-24 md:pt-36`}
    >
      <div className="grid gap-8 md:grid-cols-[1fr_1.1fr] md:gap-16">
        <h2 id="messaged-title" className={HEADING}>
          ¿Te llegó un mensaje nuestro?
        </h2>
        <div className="grid content-start gap-4 text-lg leading-relaxed text-soft">
          <p>
            Te escribió Zoe, la asistente virtual de Impulza. Sacamos tu número
            de la ficha pública de tu negocio en Google Maps. Las respuestas las
            puede escribir ella, con inteligencia artificial, y a veces contesta
            una persona.
          </p>
          <p>
            Si no querés que te escribamos más, respondé solamente{" "}
            <strong className="rounded-md bg-impulse px-2 py-0.5 font-semibold text-ink">
              BAJA
            </strong>
            .
          </p>
          <p className="flex flex-wrap gap-x-6 gap-y-2 text-ink">
            <Link href="/privacy" className={TEXT_LINK}>
              Qué hacemos con tus datos
            </Link>
            <Link href="/privacy#data-deletion" className={TEXT_LINK}>
              Pedir que los borremos
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

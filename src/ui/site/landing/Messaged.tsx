import Link from "next/link";
import { ChatSample } from "@/src/ui/site/landing/ChatSample";
import { Display } from "@/src/ui/site/landing/Display";
import { SECONDARY_BUTTON, SECTION } from "@/src/ui/site/styles";

/** The closing band, for whoever got our first message and came to look. */
export function Messaged() {
  return (
    <section
      aria-labelledby="messaged-title"
      className="closing overflow-clip py-24 md:py-32"
    >
      <div
        className={`${SECTION} grid items-center gap-14 lg:grid-cols-[1.25fr_1fr]`}
      >
        <div>
          <Display
            id="messaged-title"
            lines={["¿Te llegó", "un mensaje", "nuestro?"]}
          />
          <div
            data-reveal="up"
            className="mt-7 grid max-w-xl gap-4 text-lg leading-relaxed"
          >
            <p>
              Te escribió Zoe, la asistente virtual de Impulza. Sacamos tu
              número de la ficha pública de tu negocio en Google Maps. Las
              respuestas las puede escribir ella, con inteligencia artificial, y
              a veces contesta una persona.
            </p>
            <p>
              Si no querés que te escribamos más, respondé solamente{" "}
              <strong className="inline-block rounded-md bg-ink px-2 py-0.5 font-semibold text-white">
                BAJA
              </strong>
              .
            </p>
            <p className="mt-2 flex flex-wrap gap-3 text-base">
              <Link
                href="/privacy"
                className="press inline-flex items-center rounded-xl bg-ink px-5 py-3 text-sm font-medium text-white"
              >
                Qué hacemos con tus datos
              </Link>
              <Link href="/privacy#data-deletion" className={SECONDARY_BUTTON}>
                Pedir que los borremos
              </Link>
            </p>
          </div>
        </div>
        <ChatSample />
      </div>
    </section>
  );
}

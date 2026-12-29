import type { PublicContact } from "@/src/server/publicContact";
import { ArrowIcon } from "@/src/ui/icons";
import { ChatSample } from "@/src/ui/site/landing/ChatSample";
import { PhoneSample } from "@/src/ui/site/PhoneSample";
import {
  PRIMARY_BUTTON,
  PRIMARY_KNOB,
  SECTION,
  TEXT_LINK,
} from "@/src/ui/site/styles";

export function Hero({ contact }: { contact: PublicContact }) {
  return (
    <section className={`${SECTION} pt-14 md:pt-24`}>
      <h1 className="hero-title max-w-5xl font-display text-[clamp(3.25rem,11.5vw,8.75rem)] leading-[0.92] font-semibold tracking-[-0.045em] text-balance">
        Dale impulso a tu negocio
      </h1>
      <div className="hero-follow mt-8 grid items-end gap-8 md:grid-cols-[1.4fr_1fr]">
        <p className="max-w-xl text-lg leading-relaxed text-soft md:text-xl">
          En Impulza armamos la página web de tu negocio, o mejoramos la que ya
          tenés. Todo se charla por WhatsApp con Zoe, nuestra asistente virtual,
          y primero ves cómo queda, sin compromiso.
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 md:justify-end">
          <a href="#how-it-works" className={PRIMARY_BUTTON}>
            Ver cómo funciona
            <span className={PRIMARY_KNOB}>
              <ArrowIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </a>
          {contact.email && (
            <a
              href={`mailto:${contact.email}`}
              className={`text-sm font-medium ${TEXT_LINK}`}
            >
              Escribinos por correo
            </a>
          )}
        </div>
      </div>

      <div className="hero-stage mt-12 grid items-center gap-12 rounded-[2rem] px-4 py-10 md:mt-16 md:grid-cols-[1.1fr_1fr] md:rounded-[2.5rem] md:px-12 md:py-14">
        <ChatSample />
        <PhoneSample />
      </div>
    </section>
  );
}

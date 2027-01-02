import Image from "next/image";
import type { PublicContact } from "@/src/server/publicContact";
import { ArrowIcon } from "@/src/ui/icons";
import { BrandMark } from "@/src/ui/BrandMark";
import { order } from "@/src/ui/site/landing/Display";
import cake from "@/src/ui/site/photos/cake-hero.jpg";
import {
  PRIMARY_BUTTON,
  PRIMARY_KNOB,
  SECONDARY_BUTTON,
  SECTION,
} from "@/src/ui/site/styles";
import { whatsappHref } from "@/src/ui/site/WhatsApp";

/** A round seal that keeps turning. It repeats what the page says below. */
function Seal() {
  return (
    <div aria-hidden className="seal">
      <svg viewBox="0 0 120 120" className="seal-ring">
        <path
          id="seal-circle"
          d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1-90 0"
          fill="none"
        />
        <text>
          <textPath href="#seal-circle" textLength="278">
            PRIMERO MIRÁS · DESPUÉS DECIDÍS ·
          </textPath>
        </text>
      </svg>
      <BrandMark className="seal-mark" />
    </div>
  );
}

const LINES = ["Dale", "impulso a", "tu negocio"];

export function Hero({ contact }: { contact: PublicContact }) {
  return (
    <section data-hero className="hero">
      <div className="hero-photo">
        <div data-parallax="hero" className="hero-drift">
          <Image
            src={cake}
            alt="A smiling person in a yellow sweater holding a slice of layer cake against an orange background"
            lang="en"
            placeholder="blur"
            loading="eager"
            fetchPriority="high"
            sizes="(min-width: 48rem) 100vw, 190vw"
            className="hero-image"
          />
        </div>
        <Seal />
      </div>

      <div className={`${SECTION} hero-copy`}>
        <h1 className="display hero-title">
          {LINES.map((line, index) => (
            <span key={line} className="display-line" style={order(index)}>
              <span>{line}</span>{" "}
            </span>
          ))}
        </h1>
        <p
          className="hero-follow mt-6 max-w-md text-base leading-relaxed md:text-lg"
          style={order(0)}
        >
          En Impulza armamos la página web de tu negocio, o mejoramos la que ya
          tenés. Todo se charla por WhatsApp con Zoe, nuestra asistente virtual,
          y primero ves cómo queda, sin compromiso.
        </p>
        <div
          className="hero-follow mt-7 flex flex-wrap items-center gap-3"
          style={order(1)}
        >
          {contact.whatsapp && (
            <a
              href={whatsappHref(contact.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className={SECONDARY_BUTTON}
            >
              Escribile a Zoe por WhatsApp
            </a>
          )}
          <a href="#how-it-works" className={PRIMARY_BUTTON}>
            Ver cómo funciona
            <span className={PRIMARY_KNOB}>
              <ArrowIcon className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </a>
          {contact.email ? (
            <a href={`mailto:${contact.email}`} className={SECONDARY_BUTTON}>
              Escribinos por correo
            </a>
          ) : (
            <a href="#included" className={SECONDARY_BUTTON}>
              Qué incluye
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

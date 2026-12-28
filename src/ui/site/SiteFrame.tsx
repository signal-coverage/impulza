import Link from "next/link";
import { PANEL_HOME } from "@/src/server/access";
import type { PublicContact } from "@/src/server/publicContact";
import { BrandMark } from "@/src/ui/BrandMark";
import { TEXT_LINK } from "@/src/ui/site/styles";

/** Sections of the landing page, linked from the header of every public page. */
const SECTIONS = [
  ["how-it-works", "Cómo funciona"],
  ["included", "Qué incluye"],
  ["values", "Valores"],
] as const;

export function MailLink({ email }: { email: string }) {
  return (
    <a className={TEXT_LINK} href={`mailto:${email}`}>
      {email}
    </a>
  );
}

function ContactDetails({ contact }: { contact: PublicContact }) {
  const { legalName, email, address } = contact;
  const rows = [
    ["Responsable", legalName],
    ["Domicilio", address],
    ["Correo", email && <MailLink email={email} />],
  ] as const;
  const known = rows.filter(([, value]) => value);
  if (known.length === 0) return null;
  return (
    <dl className="grid gap-1">
      {known.map(([label, value]) => (
        <div key={label} className="flex flex-wrap gap-x-2">
          <dt className="text-soft">{label}:</dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2 rounded-full font-display text-xl font-semibold tracking-tight"
    >
      <BrandMark className="size-8" />
      Impulza
    </Link>
  );
}

function Header() {
  return (
    <header className="sticky top-3 z-20 px-3">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-full border border-line bg-white/90 py-1.5 pr-1.5 pl-2 shadow-[0_12px_30px_-18px_rgb(0_0_0/0.35)] backdrop-blur">
        <Brand />
        <nav aria-label="Principal" className="flex items-center gap-1 text-sm">
          {SECTIONS.map(([id, label]) => (
            <Link
              key={id}
              href={`/#${id}`}
              className="hidden rounded-full px-3 py-2 hover:bg-mist md:block"
            >
              {label}
            </Link>
          ))}
          <Link
            href="/privacy"
            className="rounded-full bg-ink px-4 py-2 text-white hover:bg-ink/85"
          >
            Privacidad
          </Link>
        </nav>
      </div>
    </header>
  );
}

function Footer({ contact }: { contact: PublicContact }) {
  return (
    <footer className="mt-20 border-t border-line text-sm">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start justify-items-start gap-4">
          <Brand />
          <ContactDetails contact={contact} />
          {!contact.email && (
            <p className="max-w-md text-soft">
              Para hablar con nosotros, respondé cualquiera de nuestros mensajes
              de WhatsApp.
            </p>
          )}
        </div>
        <nav
          aria-label="Pie de página"
          className="flex flex-col items-start gap-2 md:items-end"
        >
          <Link href="/privacy" className={TEXT_LINK}>
            Política de privacidad
          </Link>
          <Link href="/privacy#data-deletion" className={TEXT_LINK}>
            Cómo borrar tus datos
          </Link>
          {/* A plain link: nothing of the panel is fetched ahead of time. */}
          <a
            href={PANEL_HOME}
            rel="nofollow"
            className="mt-4 text-xs text-soft hover:underline"
          >
            Acceso al panel
          </a>
        </nav>
      </div>
    </footer>
  );
}

/** Header and footer of the pages anyone may read. */
export function SiteFrame({
  contact,
  children,
}: {
  contact: PublicContact;
  children: React.ReactNode;
}) {
  return (
    <div className="public-site flex min-h-dvh flex-col bg-white pt-3 text-ink">
      <a
        href="#content"
        className="sr-only rounded-full bg-ink px-4 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-30"
      >
        Saltar al contenido
      </a>
      <Header />
      <main id="content" className="flex-1">
        {children}
      </main>
      <Footer contact={contact} />
    </div>
  );
}

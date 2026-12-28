import Link from "next/link";
import { PANEL_HOME } from "@/src/server/access";
import type { PublicContact } from "@/src/server/publicContact";

const LINK = "underline underline-offset-4 hover:no-underline";

export function MailLink({ email }: { email: string }) {
  return (
    <a className={LINK} href={`mailto:${email}`}>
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

/** Header and footer of the pages anyone may read. */
export function SiteFrame({
  contact,
  children,
}: {
  contact: PublicContact;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-white text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            Que te vean
          </Link>
          <nav aria-label="Principal">
            <Link href="/privacy" className="text-sm hover:underline">
              Privacidad
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-line bg-paper text-sm">
        <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 md:grid-cols-[1.4fr_1fr]">
          <div className="grid content-start gap-3">
            <p className="text-base font-semibold tracking-tight">
              Que te vean
            </p>
            <ContactDetails contact={contact} />
            {!contact.email && (
              <p className="max-w-md text-soft">
                Para hablar con nosotros, respondé cualquiera de nuestros
                mensajes de WhatsApp.
              </p>
            )}
          </div>
          <nav
            aria-label="Pie de página"
            className="flex flex-col items-start gap-2 md:items-end"
          >
            <Link href="/privacy" className={LINK}>
              Política de privacidad
            </Link>
            <Link href="/privacy#data-deletion" className={LINK}>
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
    </div>
  );
}

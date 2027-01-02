import Link from "next/link";
import type { PublicContact } from "@/src/server/publicContact";
import { Brand } from "@/src/ui/site/Brand";
import { Header } from "@/src/ui/site/Header";
import { SECTIONS } from "@/src/ui/site/sections";
import { TEXT_LINK } from "@/src/ui/site/styles";
import { WhatsAppButton, whatsappHref } from "@/src/ui/site/WhatsApp";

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
          <dt className="text-white/65">{label}:</dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The name, as wide as the page. The brand above already says it aloud. */
function Wordmark() {
  return (
    <div aria-hidden className="wordmark">
      <p data-reveal="letters">
        {[..."IMPULZA"].map((letter, index) => (
          <span key={index} style={{ "--i": index } as React.CSSProperties}>
            {letter}
          </span>
        ))}
      </p>
    </div>
  );
}

function Footer({ contact }: { contact: PublicContact }) {
  return (
    <footer
      className={`site-footer overflow-clip bg-ink text-sm text-white ${contact.whatsapp ? "pb-20" : ""}`}
    >
      <div className="mx-auto grid max-w-[90rem] gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr] md:px-8">
        <div className="grid content-start justify-items-start gap-4">
          <Brand />
          <ContactDetails contact={contact} />
          {!contact.email && (
            <p className="max-w-md text-white/65">
              {contact.whatsapp ? (
                <>
                  Para hablar con nosotros,{" "}
                  <a
                    href={whatsappHref(contact.whatsapp)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={TEXT_LINK}
                  >
                    escribinos por WhatsApp
                  </a>
                  .
                </>
              ) : (
                <>
                  Para hablar con nosotros, respondé cualquiera de nuestros
                  mensajes de WhatsApp.
                </>
              )}
            </p>
          )}
        </div>
        <nav aria-label="Pie de página" className="contents">
          <div className="flex flex-col items-start gap-3">
            {SECTIONS.map(([id, label]) => (
              <Link key={id} href={`/#${id}`} className="nav-link">
                {label}
              </Link>
            ))}
          </div>
          <div className="flex flex-col items-start gap-3 md:items-end">
            <Link href="/privacy" className={TEXT_LINK}>
              Política de privacidad
            </Link>
            <Link href="/privacy#data-deletion" className={TEXT_LINK}>
              Cómo borrar tus datos
            </Link>
          </div>
        </nav>
      </div>
      <Wordmark />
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
    <div className="public-site flex min-h-dvh flex-col bg-paper text-ink">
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
      {contact.whatsapp && <WhatsAppButton number={contact.whatsapp} />}
    </div>
  );
}

/** The delivered page. All text a visitor reads uses Argentine voseo. */
// A standalone static file, not a Next page: plain <head> and <img> on purpose.
/* eslint-disable @next/next/no-head-element, @next/next/no-img-element */
import type { SiteData } from "@/src/domain/types";

export interface PageProps {
  data: SiteData;
  photos: string[];
  whatsappUrl: string | null;
  stylesheetUrl: string;
  proposalBanner: boolean;
}

export function WhatsAppButton({ url }: { url: string | null }) {
  if (!url) return null;
  return (
    <a className="button" href={url} rel="noopener">
      Escribinos por WhatsApp
    </a>
  );
}

export function Page({
  data,
  photos,
  whatsappUrl,
  stylesheetUrl,
  proposalBanner,
}: PageProps) {
  const services = data.services.filter((service) => service.trim());
  return (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{data.name}</title>
        {data.tagline && <meta name="description" content={data.tagline} />}
        <link rel="stylesheet" href={stylesheetUrl} />
      </head>
      <body>
        {proposalBanner && (
          <div className="banner">
            Propuesta de Impulza: esta es una muestra sin compromiso, todavía
            no es el sitio publicado.
          </div>
        )}
        <header className="hero">
          <div className="wrap">
            <h1>{data.name}</h1>
            {data.tagline && <p>{data.tagline}</p>}
            <WhatsAppButton url={whatsappUrl} />
          </div>
        </header>
        <main className="wrap">
          {data.description && (
            <section>
              <h2>Quiénes somos</h2>
              <p className="lead">{data.description}</p>
            </section>
          )}
          {services.length > 0 && (
            <section>
              <h2>Servicios</h2>
              <ul className="services">
                {services.map((service, index) => (
                  <li key={index}>{service}</li>
                ))}
              </ul>
            </section>
          )}
          {photos.length > 0 && (
            <section>
              <h2>Fotos</h2>
              <div className="photos">
                {photos.map((photo, index) => (
                  <img
                    key={index}
                    src={photo}
                    alt={`${data.name}, foto ${index + 1}`}
                    loading="lazy"
                  />
                ))}
              </div>
            </section>
          )}
          {(data.hours || data.address) && (
            <section className="info">
              {data.hours && (
                <div>
                  <h2>Horarios</h2>
                  <p>{data.hours}</p>
                </div>
              )}
              {data.address && (
                <div>
                  <h2>Dirección</h2>
                  <p>{data.address}</p>
                </div>
              )}
            </section>
          )}
        </main>
        <footer>
          <div className="wrap">
            <WhatsAppButton url={whatsappUrl} />
            <p>{data.name}</p>
          </div>
        </footer>
      </body>
    </html>
  );
}

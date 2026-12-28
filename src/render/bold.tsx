/**
 * The bold design: a poster look, dark, with big condensed capitals and blocks
 * of color. All text a visitor reads uses Argentine voseo.
 */
// A standalone static file, not a Next page: plain <img> on purpose.
/* eslint-disable @next/next/no-img-element */
import { listed, Shell } from "@/src/render/shell";
import { WhatsAppButton, type PageProps } from "@/src/render/template";

export function BoldPage(props: PageProps) {
  const { data, photos, whatsappUrl } = props;
  const services = listed(data.services);
  return (
    <Shell {...props}>
      <header className="poster">
        <div className="wrap">
          <h1>{data.name}</h1>
          {data.tagline && <p>{data.tagline}</p>}
          <WhatsAppButton url={whatsappUrl} />
        </div>
      </header>
      <main>
        {services.length > 0 && (
          <section className="wrap">
            <h2>Servicios</h2>
            <ol className="tiles">
              {services.map((service, index) => (
                <li key={index}>{service}</li>
              ))}
            </ol>
          </section>
        )}
        {data.description && (
          <section className="statement">
            <div className="wrap">
              <h2>Quiénes somos</h2>
              <p>{data.description}</p>
            </div>
          </section>
        )}
        {photos.length > 0 && (
          <section className="wrap">
            <h2>Fotos</h2>
            <div className="mosaic">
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
          <section className="wrap facts">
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
          <p>{data.name}</p>
          <WhatsAppButton url={whatsappUrl} />
        </div>
      </footer>
    </Shell>
  );
}

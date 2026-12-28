/**
 * The editorial design: a printed-page look, with serif headings, hairlines and
 * numbered services. All text a visitor reads uses Argentine voseo.
 */
// A standalone static file, not a Next page: plain <img> on purpose.
/* eslint-disable @next/next/no-img-element */
import { listed, Shell } from "@/src/render/shell";
import { WhatsAppButton, type PageProps } from "@/src/render/template";

export function EditorialPage(props: PageProps) {
  const { data, photos, whatsappUrl } = props;
  const services = listed(data.services);
  return (
    <Shell {...props}>
      <header className="masthead">
        <div className="wrap">
          <h1>{data.name}</h1>
          {data.tagline && <p className="tagline">{data.tagline}</p>}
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
            <ol className="menu">
              {services.map((service, index) => (
                <li key={index}>{service}</li>
              ))}
            </ol>
          </section>
        )}
        {photos.length > 0 && (
          <section>
            <h2>Fotos</h2>
            <div className="gallery">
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
          <section>
            <h2>Dónde y cuándo</h2>
            <div className="details">
              {data.hours && (
                <div>
                  <h3>Horarios</h3>
                  <p>{data.hours}</p>
                </div>
              )}
              {data.address && (
                <div>
                  <h3>Dirección</h3>
                  <p>{data.address}</p>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
      <footer>
        <div className="wrap">
          <p className="signature">{data.name}</p>
          <WhatsAppButton url={whatsappUrl} />
        </div>
      </footer>
    </Shell>
  );
}

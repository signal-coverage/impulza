/** What every design after the classic one shares. */
// A standalone static file, not a Next page: plain <head> on purpose.
/* eslint-disable @next/next/no-head-element */
import type { PageProps } from "@/src/render/template";

export function Shell({
  data,
  stylesheetUrl,
  proposalBanner,
  children,
}: Pick<PageProps, "data" | "stylesheetUrl" | "proposalBanner"> & {
  children: React.ReactNode;
}) {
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
            Propuesta de Impulza: esta es una muestra sin compromiso, todavía no
            es el sitio publicado.
          </div>
        )}
        {children}
      </body>
    </html>
  );
}

export const listed = (services: string[]) =>
  services.filter((service) => service.trim());

import type { ServiceStatus } from "@/src/server/env";

type Variable = ServiceStatus["variables"][number];

function Variables({
  variables,
  missing,
}: {
  variables: Variable[];
  missing: string;
}) {
  return (
    <ul className="grid gap-1.5">
      {variables.map(({ name, set }) => (
        <li
          key={name}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-3 py-1.5"
        >
          <code className="text-xs break-all">{name}</code>{" "}
          <span className={`text-xs ${set ? "font-medium" : "text-soft"}`}>
            {set ? "Set" : missing}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * One service. `children` sits under its variables: a form to set them goes
 * there.
 */
function ServiceRow({
  service,
  children,
}: {
  service: ServiceStatus;
  children?: React.ReactNode;
}) {
  const { name, purpose, configured, variables, optional } = service;
  return (
    <li
      data-service
      className="grid gap-4 rounded-xl border border-line p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-8"
    >
      <div className="grid content-start justify-items-start gap-2">
        <h2 className="text-base font-medium">{name}</h2>
        <p className="text-sm text-soft">{purpose}</p>
        <p
          className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${configured ? "border-ink bg-ink text-white" : "border-line"}`}
        >
          <span
            aria-hidden
            className={`size-1.5 rounded-full ${configured ? "bg-impulse" : "bg-soft"}`}
          />
          {configured ? "Configured" : "Not configured"}
        </p>
      </div>
      <div className="grid content-start gap-3">
        <Variables variables={variables} missing="Missing" />
        {optional.length > 0 && (
          <div className="grid gap-1.5">
            <p className="text-xs text-soft">Optional</p>
            <Variables variables={optional} missing="Not set" />
          </div>
        )}
        {children}
      </div>
    </li>
  );
}

export function ServiceList({ services }: { services: ServiceStatus[] }) {
  return (
    <ul className="grid gap-4">
      {services.map((service) => (
        <ServiceRow key={service.name} service={service} />
      ))}
    </ul>
  );
}

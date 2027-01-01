import { keyLabel, type ServiceKey } from "@/src/domain/serviceKey";
import type { ServiceStatus, VariableStatus } from "@/src/server/env";
import { KEY_HINTS } from "@/src/ui/settings/keyHints";
import { ProviderChoice } from "@/src/ui/settings/ProviderChoice";
import { ServiceKeyLine } from "@/src/ui/settings/ServiceKey";

/** The one key that usually holds what the app already knows. */
const ALERTS_ADDRESS: ServiceKey = "OWNER_NOTIFICATION_EMAIL";

/** The app's keys are typed here; the deployment's are only listed. */
function Variables({
  variables,
  missing,
  blocked,
  email,
  setup,
}: {
  variables: VariableStatus[];
  missing: string;
  blocked: string | null;
  email?: string;
  /** The required keys, on the setup page. */
  setup?: ServiceKey[];
}) {
  return (
    <ul className="grid gap-1.5">
      {variables.map((variable) => {
        const { name, set, app } = variable;
        return app ? (
          <ServiceKeyLine
            key={name}
            variable={variable}
            app={app}
            missing={missing}
            blocked={blocked}
            suggestion={name === ALERTS_ADDRESS ? email : undefined}
            setup={
              setup && {
                required: setup.includes(name as ServiceKey),
                hint: KEY_HINTS[name as ServiceKey],
              }
            }
          />
        ) : (
          <li
            key={name}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-3 py-1.5"
          >
            <span className="text-xs font-medium wrap-anywhere">
              {keyLabel(name)}
            </span>{" "}
            <span className={`text-xs ${set ? "font-medium" : "text-soft"}`}>
              {set ? "Set" : missing}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** How far a service is, on the setup page: only saved keys count there. */
function progress(variables: VariableStatus[], required: ServiceKey[]) {
  const needed = variables.filter((v) =>
    required.includes(v.name as ServiceKey),
  );
  if (needed.length === 0) return { done: false, label: "Optional" };
  const left = needed.filter((v) => !v.app?.saved || v.app.problem).length;
  return { done: left === 0, label: left === 0 ? "Ready" : `${left} to add` };
}

function ServiceRow({
  service,
  blocked,
  email,
  setup,
}: {
  service: ServiceStatus;
  blocked: string | null;
  email?: string;
  setup?: ServiceKey[];
}) {
  const { name, purpose, provider, configured } = service;
  // The setup is for typing keys, each marked: one list, without what only the
  // deployment sets.
  const variables = setup
    ? [...service.variables, ...service.optional].filter(
        (variable) => variable.app,
      )
    : service.variables;
  const optional = setup ? [] : service.optional;
  const { done, label } = setup
    ? progress(variables, setup)
    : {
        done: configured,
        label: configured ? "Configured" : "Not configured",
      };
  return (
    <li
      data-service
      className="grid gap-4 rounded-xl border border-line p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-8"
    >
      <div className="grid content-start justify-items-start gap-2">
        <h2 className="text-base font-medium">
          {setup ? service.enables : name}
        </h2>
        {setup && <p className="text-xs font-medium">{name}</p>}
        <p className="text-sm text-soft">{purpose}</p>
        <p
          className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${done ? "border-ink bg-ink text-white" : "border-line"}`}
        >
          <span
            aria-hidden
            className={`size-1.5 rounded-full ${done ? "bg-impulse" : "bg-soft"}`}
          />
          {label}
        </p>
      </div>
      <div className="grid content-start gap-3">
        {provider && <ProviderChoice provider={provider} />}
        <Variables
          variables={variables}
          missing="Missing"
          blocked={blocked}
          email={email}
          setup={setup}
        />
        {optional.length > 0 && (
          <div className="grid gap-1.5">
            <p className="text-xs text-soft">Optional</p>
            <Variables
              variables={optional}
              missing="Not set"
              blocked={blocked}
              email={email}
            />
          </div>
        )}
      </div>
    </li>
  );
}

export function ServiceList({
  services,
  blocked,
  email,
  setup,
}: {
  services: ServiceStatus[];
  /** Why keys cannot be saved, or null. */
  blocked: string | null;
  /** The signed-in user's, offered as the address for alerts. */
  email?: string;
  /**
   * The required keys, for the setup page: services are headed by what they
   * enable, and each key says whether it is required and what it is for.
   */
  setup?: ServiceKey[];
}) {
  return (
    <ul className="grid gap-4">
      {services.map((service) => (
        <ServiceRow
          key={service.name}
          service={service}
          blocked={blocked}
          email={email}
          setup={setup}
        />
      ))}
    </ul>
  );
}

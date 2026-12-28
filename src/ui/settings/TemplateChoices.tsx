"use client";

import { Notices } from "@/src/ui/Notices";
import type { Outputs } from "@/src/ui/trpc";

type Overview = Outputs["templates"]["get"];
type Current = Overview["current"][number];
export type Purpose = Current["purpose"];
type Ref = { name: string; language: string };

const PURPOSES: Record<Purpose, string> = {
  FIRST: "First message",
  FOLLOW_UP: "Follow-up",
  RESUME: "Resume a chat",
};

// Meta allows no "|" in a template name or language.
const keyOf = ({ name, language }: Ref) => `${name}|${language}`;
const labelOf = ({ name, language }: Ref) => `${name} (${language})`;

const choosable = (template: { status: string; problem: string | null }) =>
  template.status === "APPROVED" && !template.problem;

function fallbackLabel({ fallback }: Current): string {
  const from =
    fallback.source === "ENV" ? "From WHATSAPP_TEMPLATE_NAME" : "Default";
  return `${from}: ${labelOf(fallback)}`;
}

/** What Meta says about the template in use, when the list was read. */
function warning({ status }: Current, listed: boolean): string | null {
  if (!listed || status === "APPROVED") return null;
  return status === null
    ? "This template is not on the account: Meta will refuse it."
    : `Meta reports it as ${status}: it cannot be sent until approved.`;
}

function Choice({
  current,
  available,
  disabled,
  onChoose,
}: {
  current: Current;
  available: Overview["available"];
  disabled: boolean;
  onChoose: (purpose: Purpose, template: Ref | null) => void;
}) {
  const { purpose, source, text } = current;
  const options: Ref[] = (available ?? []).filter(choosable);
  const chosen = source === "SETTINGS" ? current : null;
  // The choice stays visible even if it can no longer be chosen.
  if (chosen && !options.some((o) => keyOf(o) === keyOf(chosen))) {
    options.push(chosen);
  }
  const note = warning(current, available !== null);

  return (
    <div className="grid gap-1">
      <label className="grid gap-1 text-xs text-soft">
        {PURPOSES[purpose]}
        <select
          value={chosen ? keyOf(chosen) : ""}
          disabled={disabled}
          onChange={(event) => {
            const picked = options.find(
              (o) => keyOf(o) === event.target.value,
            );
            onChoose(
              purpose,
              picked
                ? { name: picked.name, language: picked.language }
                : null,
            );
          }}
          className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
        >
          <option value="">{fallbackLabel(current)}</option>
          {options.map((option) => (
            <option key={keyOf(option)} value={keyOf(option)}>
              {labelOf(option)}
            </option>
          ))}
        </select>
      </label>
      {note && <p className="text-xs font-medium">{note}</p>}
      {text && (
        <details className="text-xs text-soft">
          <summary className="cursor-pointer">Message text</summary>
          <p lang="es" className="pt-1 wrap-anywhere whitespace-pre-wrap">
            {text}
          </p>
        </details>
      )}
    </div>
  );
}

/** Which template each message uses, and what the account has. */
export function TemplateChoices({
  overview,
  disabled,
  onChoose,
}: {
  overview: Overview;
  disabled: boolean;
  onChoose: (purpose: Purpose, template: Ref | null) => void;
}) {
  const { current, available, error } = overview;
  return (
    <>
      <Notices
        error={
          error &&
          `${error} Sending keeps working with the templates shown below.`
        }
      />
      {current.map((item) => (
        <Choice
          key={item.purpose}
          current={item}
          available={available}
          disabled={disabled}
          onChoose={onChoose}
        />
      ))}
      {available && (
        <div className="grid gap-1 border-t border-line pt-4">
          <h3 className="text-sm font-medium">On the account</h3>
          <ul className="divide-y divide-line text-sm">
            {available.map((template) => (
              <li key={keyOf(template)} className="grid py-2">
                <span className="flex justify-between gap-3">
                  <span className="min-w-0 wrap-anywhere">
                    {labelOf(template)}
                  </span>
                  <span
                    className={
                      template.status === "APPROVED"
                        ? "font-medium"
                        : "text-soft"
                    }
                  >
                    {template.status}
                  </span>
                </span>
                <span className="text-xs text-soft">
                  {template.category}
                  {template.problem ? ` · ${template.problem}` : ""}
                </span>
              </li>
            ))}
            {available.length === 0 && (
              <li className="py-2 text-soft">No templates yet.</li>
            )}
          </ul>
        </div>
      )}
    </>
  );
}

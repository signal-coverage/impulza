"use client";

import { Button } from "@heroui/react";
import { useState } from "react";
import { languageLabel, templateLabel } from "@/src/domain/template";
import { Notices } from "@/src/ui/Notices";
import { SelectField } from "@/src/ui/SelectField";
import { TemplatePreviewDialog } from "@/src/ui/settings/TemplatePreviewDialog";
import type { Outputs } from "@/src/ui/trpc";

type Overview = Outputs["templates"]["get"];
type Current = Overview["current"][number];
export type Purpose = Current["purpose"];
type Ref = { name: string; language: string };

export const PURPOSES: Record<Purpose, string> = {
  FIRST: "First message",
  FOLLOW_UP: "Follow-up",
  RESUME: "Resume a chat",
};

// Meta allows no "|" in a template name or language.
const keyOf = ({ name, language }: Ref) => `${name}|${language}`;
const labelOf = ({ name, language }: Ref) =>
  `${templateLabel(name)} (${languageLabel(language)})`;
// A key always has its "|", so this is no template.
const FALLBACK = "default";

const choosable = (template: { status: string; problem: string | null }) =>
  template.status === "APPROVED" && !template.problem;

function fallbackLabel({ fallback }: Current): string {
  const from = fallback.source === "ENV" ? "Set in deployment" : "Default";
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
  saving,
  onChoose,
}: {
  current: Current;
  available: Overview["available"];
  disabled: boolean;
  saving: boolean;
  onChoose: (purpose: Purpose, template: Ref | null) => void;
}) {
  const { purpose, source } = current;
  const options: Ref[] = (available ?? []).filter(choosable);
  const chosen = source === "SETTINGS" ? current : null;
  // The choice stays visible even if it can no longer be chosen.
  if (chosen && !options.some((o) => keyOf(o) === keyOf(chosen))) {
    options.push(chosen);
  }
  const note = warning(current, available !== null);

  const [previewing, setPreviewing] = useState(false);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-1">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <SelectField
            label={PURPOSES[purpose]}
            saving={saving}
            value={chosen ? keyOf(chosen) : FALLBACK}
            options={[
              [FALLBACK, fallbackLabel(current)],
              ...options.map((o): [string, string] => [keyOf(o), labelOf(o)]),
            ]}
            isDisabled={disabled}
            onChange={(next) => {
              const picked = options.find((o) => keyOf(o) === next);
              onChoose(
                purpose,
                picked
                  ? { name: picked.name, language: picked.language }
                  : null,
              );
            }}
            className="disabled:bg-paper disabled:text-soft"
          />
        </div>
        <Button
          variant="outline"
          className="rounded-lg"
          aria-label={`Preview ${PURPOSES[purpose]}`}
          onPress={() => setPreviewing(true)}
        >
          Preview
        </Button>
      </div>
      {note && <p className="text-xs font-medium">{note}</p>}
      {previewing && (
        <TemplatePreviewDialog
          current={current}
          available={available}
          onClose={() => setPreviewing(false)}
        />
      )}
    </div>
  );
}

/** Which template each message uses. */
export function TemplateChoices({
  overview,
  disabled,
  saving = null,
  onChoose,
}: {
  overview: Overview;
  disabled: boolean;
  /** The purpose whose choice is being saved. */
  saving?: Purpose | null;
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
          saving={saving === item.purpose}
          onChoose={onChoose}
        />
      ))}
    </>
  );
}

"use client";

import { Button } from "@heroui/react";
import { editProblem } from "@/src/domain/template";
import { stateLabel } from "@/src/ui/format";
import type { Outputs } from "@/src/ui/trpc";

export type AccountTemplate = NonNullable<
  Outputs["templates"]["get"]["available"]
>[number];

export const templateKey = ({ name, language }: AccountTemplate) =>
  `${name}|${language}`;

const BADGES: Record<string, string> = {
  APPROVED: "border-ink bg-ink text-white",
  REJECTED: "border-ember text-ember",
  PAUSED: "border-ember text-ember",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-xs font-medium ${BADGES[status] ?? "border-line text-soft"}`}
    >
      {stateLabel(status)}
    </span>
  );
}

function Row({
  template,
  onEdit,
}: {
  template: AccountTemplate;
  /** Absent for a user who may not edit them. */
  onEdit?: () => void;
}) {
  const { name, language, status, category, text, problem } = template;
  // Why it cannot be edited is only of use to someone who edits.
  const blocked = onEdit ? editProblem(template) : null;

  return (
    <li className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
      <div className="grid gap-2">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium wrap-anywhere">
            {name} ({language})
          </span>
          <StatusBadge status={status} />
          <span className="text-xs text-soft">{category}</span>
        </p>
        <p
          lang="es"
          className="line-clamp-4 rounded-xl rounded-tl-sm bg-paper px-3 py-2 text-sm wrap-anywhere whitespace-pre-wrap"
        >
          {text}
        </p>
        {problem && (
          <p className="text-xs font-medium">Cannot be sent: {problem}</p>
        )}
        {blocked && <p className="text-xs text-soft">{blocked}</p>}
      </div>
      {onEdit && !blocked && (
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start rounded-lg"
          aria-label={`Edit ${name} (${language})`}
          onPress={onEdit}
        >
          Edit
        </Button>
      )}
    </li>
  );
}

/** Every template of the account. */
export function TemplateList({
  templates,
  onEdit,
  editor,
}: {
  templates: AccountTemplate[];
  /** Absent for a user who may not edit them. */
  onEdit?: (template: AccountTemplate) => void;
  /** Stands where the row being edited was. */
  editor?: { key: string; node: React.ReactNode };
}) {
  if (templates.length === 0) {
    return <p className="text-sm text-soft">No templates yet.</p>;
  }
  return (
    <ul className="grid gap-3">
      {templates.map((template) => {
        const key = templateKey(template);
        return editor?.key === key ? (
          <li key={key}>{editor.node}</li>
        ) : (
          <Row
            key={key}
            template={template}
            onEdit={onEdit && (() => onEdit(template))}
          />
        );
      })}
    </ul>
  );
}

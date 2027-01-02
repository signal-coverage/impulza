"use client";

import { Button, Chip } from "@heroui/react";
import {
  editProblem,
  languageLabel,
  templateLabel,
} from "@/src/domain/template";
import { stateLabel } from "@/src/ui/format";
import type { Outputs } from "@/src/ui/trpc";

export type AccountTemplate = NonNullable<
  Outputs["templates"]["get"]["available"]
>[number];

export const templateKey = ({
  name,
  language,
}: Pick<AccountTemplate, "name" | "language">) => `${name}|${language}`;

// The others, such as pending, are outlined and quiet.
const STATUS_STYLES: Record<string, string> = {
  APPROVED: "border-ink bg-ink text-white",
  REJECTED: "border-ember bg-transparent text-ember",
  PAUSED: "border-ember bg-transparent text-ember",
};

function Tag({
  className = "border-line bg-transparent text-soft",
  children,
}: {
  className?: string;
  children: string;
}) {
  return (
    <Chip size="sm" className={`border ${className}`}>
      <Chip.Label>{children}</Chip.Label>
    </Chip>
  );
}

function Row({
  template,
  inUse,
  onEdit,
}: {
  template: AccountTemplate;
  /** The messages sent with it. */
  inUse?: string[];
  /** Absent for a user who may not edit them. */
  onEdit?: () => void;
}) {
  const { name, language, status, category, problem } = template;
  const label = `${templateLabel(name)} (${languageLabel(language)})`;
  // Why it cannot be edited is only of use to someone who edits.
  const blocked = onEdit ? editProblem(template) : null;

  return (
    <li className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
      <div className="grid gap-2">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium wrap-anywhere">{label}</span>
          <Tag className={STATUS_STYLES[status]}>{stateLabel(status)}</Tag>
          <Tag>{stateLabel(category)}</Tag>
        </p>
        {inUse && (
          <Chip size="sm" variant="secondary" className="justify-self-start">
            In use: {inUse.join(", ")}
          </Chip>
        )}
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
          aria-label={`Edit ${label}`}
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
  inUse,
  onEdit,
}: {
  templates: AccountTemplate[];
  /** By templateKey: the messages sent with each one. */
  inUse?: Record<string, string[]>;
  /** Absent for a user who may not edit them. */
  onEdit?: (template: AccountTemplate) => void;
}) {
  if (templates.length === 0) {
    return <p className="text-sm text-soft">No templates yet.</p>;
  }
  return (
    <ul className="grid gap-3">
      {templates.map((template) => (
        <Row
          key={templateKey(template)}
          template={template}
          inUse={inUse?.[templateKey(template)]}
          onEdit={onEdit && (() => onEdit(template))}
        />
      ))}
    </ul>
  );
}

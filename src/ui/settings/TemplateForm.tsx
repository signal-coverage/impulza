"use client";

import { Button } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { renderTemplate } from "@/src/domain/messages";
import {
  contentProblems,
  draftProblems,
  TEMPLATE_CATEGORIES,
  TEMPLATE_LIMITS,
  trimmedContent,
  type TemplateCategory,
  type TemplateDraft,
} from "@/src/domain/template";
import { stateLabel } from "@/src/ui/format";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import { Field } from "@/src/ui/settings/Field";
import type { AccountTemplate } from "@/src/ui/settings/TemplateList";
import { useTRPC } from "@/src/ui/trpc";

const box = "rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink";

const startOf = (template?: AccountTemplate): TemplateDraft => ({
  name: template?.name ?? "",
  language: template?.language ?? "es_AR",
  category:
    TEMPLATE_CATEGORIES.find((c) => c === template?.category) ?? "MARKETING",
  header: template?.content.header ?? "",
  body: template?.content.body ?? "",
  footer: template?.content.footer ?? "",
  example: template?.content.example ?? "",
});

/** The message as a business gets it, with the example in place of {{1}}. */
function Preview({ draft }: { draft: TemplateDraft }) {
  const { header, body, footer, example } = trimmedContent(draft);
  return (
    <div className="grid content-start gap-2 rounded-xl bg-paper p-4">
      <p className="text-xs text-soft">Preview</p>
      <div
        lang="es"
        className="grid gap-2 rounded-xl rounded-tl-sm bg-white px-3 py-2 text-sm shadow-[0_8px_20px_-14px_rgb(0_0_0/0.4)] wrap-anywhere whitespace-pre-wrap"
      >
        {header && <p className="font-semibold">{header}</p>}
        <p>
          {body ? renderTemplate(body, example || "{{1}}") : "Your message"}
        </p>
        {footer && <p className="text-xs text-soft">{footer}</p>}
      </div>
    </div>
  );
}

/** Creates a template, or edits the one given. */
export function TemplateForm({
  template,
  onSaved,
  onCancel,
}: {
  template?: AccountTemplate;
  onSaved: (message: string) => void;
  onCancel: () => void;
}) {
  const trpc = useTRPC();
  const [draft, setDraft] = useState(() => startOf(template));
  const [problems, setProblems] = useState<string[]>([]);
  const create = useMutation(trpc.templates.create.mutationOptions());
  const edit = useMutation(trpc.templates.edit.mutationOptions());
  const saving = create.isPending || edit.isPending;
  const set = (patch: Partial<TemplateDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const approved = template?.status === "APPROVED";
  const buttons = template?.buttons ?? [];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = template ? contentProblems(draft) : draftProblems(draft);
    setProblems(found);
    if (found.length > 0) return;
    if (template) {
      const { category, header, body, footer, example } = draft;
      edit.mutate(
        { id: template.id, category, header, body, footer, example },
        {
          onSuccess: () =>
            onSaved(
              `Saved "${template.name}". Meta reviews the change before it can be relied on.`,
            ),
        },
      );
    } else {
      create.mutate(draft, {
        onSuccess: () =>
          onSaved(
            `Sent "${draft.name}" to Meta for review. It can be chosen once approved.`,
          ),
      });
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={template ? `Edit ${template.name}` : "New template"}
      className="panel-in grid gap-4 rounded-xl border border-ink p-5"
    >
      <h2 className="text-base font-medium wrap-anywhere">
        {template
          ? `Edit ${template.name} (${template.language})`
          : "New template"}
      </h2>
      {approved && (
        <p className="text-xs text-soft">
          Meta reviews the change. An approved template can be edited once every
          24 hours and 10 times in 30 days.
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-3">
          {!template && (
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <Field
                label="Name"
                hint="Lowercase letters, numbers and underscores."
                value={draft.name}
                onChange={(name) => set({ name })}
                maxLength={TEMPLATE_LIMITS.name}
                autoComplete="off"
              />
              <Field
                label="Language"
                value={draft.language}
                onChange={(language) => set({ language })}
              />
            </div>
          )}
          <label className="grid gap-1 text-xs text-soft">
            Category
            <select
              value={draft.category}
              disabled={approved}
              onChange={(event) =>
                set({ category: event.target.value as TemplateCategory })
              }
              className={`${box} disabled:opacity-60`}
            >
              {TEMPLATE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {stateLabel(category)}
                </option>
              ))}
            </select>
          </label>
          <Field
            label="Header (optional)"
            value={draft.header}
            onChange={(header) => set({ header })}
            maxLength={TEMPLATE_LIMITS.header}
          />
          <label className="grid gap-1 text-xs text-soft">
            Body
            <textarea
              value={draft.body}
              onChange={(event) => set({ body: event.target.value })}
              rows={8}
              maxLength={TEMPLATE_LIMITS.body}
              lang="es"
              className={box}
            />
            <span>
              Write {"{{1}}"} where the business name goes: exactly once, and
              not at the start or end.
            </span>
          </label>
          <Field
            label="Example business name"
            hint="Meta's reviewers see it in place of the variable."
            value={draft.example}
            onChange={(example) => set({ example })}
            maxLength={TEMPLATE_LIMITS.example}
          />
          <Field
            label="Footer (optional)"
            value={draft.footer}
            onChange={(footer) => set({ footer })}
            maxLength={TEMPLATE_LIMITS.footer}
          />
          {buttons.length > 0 && (
            <p className="text-xs text-soft">
              Its buttons are kept as they are:{" "}
              {buttons.map((button) => String(button.text ?? "")).join(", ")}.
            </p>
          )}
        </div>
        <Preview draft={draft} />
      </div>
      <Notices
        error={problems.join(" ") || (create.error ?? edit.error)?.message}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="tertiary"
          className="rounded-lg"
          isDisabled={saving}
          onPress={onCancel}
        >
          Cancel
        </Button>
        <PendingButton
          type="submit"
          variant="primary"
          className="rounded-lg"
          pending={saving}
        >
          {template ? "Save changes" : "Send for review"}
        </PendingButton>
      </div>
    </form>
  );
}

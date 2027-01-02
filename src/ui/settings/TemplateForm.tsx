"use client";

import {
  Button,
  Description,
  Input,
  Label,
  Modal,
  TextArea,
  TextField,
} from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import {
  contentProblems,
  draftProblems,
  languageLabel,
  TEMPLATE_CATEGORIES,
  TEMPLATE_LANGUAGES,
  TEMPLATE_LIMITS,
  templateLabel,
  templateName,
  type TemplateDraft,
} from "@/src/domain/template";
import { stateLabel } from "@/src/ui/format";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import { SelectField } from "@/src/ui/SelectField";
import { MessagePreview } from "@/src/ui/settings/MessagePreview";
import type { AccountTemplate } from "@/src/ui/settings/TemplateList";
import { useTRPC } from "@/src/ui/trpc";

const box =
  "rounded-lg border border-line bg-white text-sm text-ink shadow-none";

// Room for the prefix the name gets when sent.
const NAME_LENGTH = TEMPLATE_LIMITS.name - templateName("a").length + 1;

function TextInput({
  label,
  value,
  onChange,
  hint,
  maxLength,
  rows,
  lang,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  maxLength?: number;
  /** More than one line. */
  rows?: number;
  lang?: string;
}) {
  return (
    <TextField
      fullWidth
      className="min-w-0 gap-1"
      value={value}
      onChange={onChange}
      maxLength={maxLength}
    >
      <Label className="text-xs font-normal text-soft">{label}</Label>
      {rows ? (
        <TextArea rows={rows} lang={lang} className={box} />
      ) : (
        <Input autoComplete="off" className={box} />
      )}
      {hint && <Description className="text-xs text-soft">{hint}</Description>}
    </TextField>
  );
}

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

/** Creates a template, or edits the one given: the content of its modal. */
export function TemplateForm({
  template,
  onSaved,
  onCancel,
  onSaving,
}: {
  template?: AccountTemplate;
  onSaved: (message: string) => void;
  onCancel: () => void;
  /** So the modal is not closed halfway. */
  onSaving?: (saving: boolean) => void;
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

  const title = template
    ? `Edit ${templateLabel(template.name)} (${languageLabel(template.language)})`
    : "New template";

  function submit(event: React.FormEvent) {
    event.preventDefault();
    // The name is typed in plain words; Meta takes it written its way.
    const sent = { ...draft, name: templateName(draft.name) };
    const found = template ? contentProblems(draft) : draftProblems(sent);
    setProblems(found);
    if (found.length > 0) return;
    onSaving?.(true);
    const onSettled = () => onSaving?.(false);
    if (template) {
      const { category, header, body, footer, example } = draft;
      edit.mutate(
        { id: template.id, category, header, body, footer, example },
        {
          onSettled,
          onSuccess: () =>
            onSaved(
              `Saved "${templateLabel(template.name)}". Meta reviews the change before it can be relied on.`,
            ),
        },
      );
    } else {
      create.mutate(sent, {
        onSettled,
        onSuccess: () =>
          onSaved(
            `Sent "${templateLabel(sent.name)}" to Meta for review. It can be chosen once approved.`,
          ),
      });
    }
  }

  const error = problems.join(" ") || (create.error ?? edit.error)?.message;

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={title}
      // The body scrolls; the title and the buttons stay in sight.
      className="flex min-h-0 flex-col gap-4"
    >
      <Modal.Header>
        <Modal.Heading className="pr-8 text-base font-medium wrap-anywhere">
          {title}
        </Modal.Heading>
      </Modal.Header>
      <Modal.Body className="m-0 grid min-h-0 content-start gap-4 overflow-y-auto p-1">
        {approved && (
          <p className="text-xs text-soft">
            Meta reviews the change. An approved template can be edited once
            every 24 hours and 10 times in 30 days.
          </p>
        )}
        <div className="grid items-start gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid content-start gap-3">
            {!template && (
              <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <TextInput
                  label="Name"
                  hint="In plain words, for example: Spring offer."
                  value={draft.name}
                  onChange={(name) => set({ name })}
                  maxLength={NAME_LENGTH}
                />
                <SelectField
                  label="Language"
                  value={draft.language}
                  options={TEMPLATE_LANGUAGES.map((code) => [
                    code,
                    languageLabel(code),
                  ])}
                  onChange={(language) => set({ language })}
                />
              </div>
            )}
            <SelectField
              label="Category"
              value={draft.category}
              options={TEMPLATE_CATEGORIES.map((c) => [c, stateLabel(c)])}
              isDisabled={approved}
              onChange={(next) => {
                const category = TEMPLATE_CATEGORIES.find((c) => c === next);
                if (category) set({ category });
              }}
              className="disabled:opacity-60"
            />
            <TextInput
              label="Header (optional)"
              value={draft.header}
              onChange={(header) => set({ header })}
              maxLength={TEMPLATE_LIMITS.header}
            />
            <TextInput
              label="Body"
              hint="Write {{1}} where the business name goes: exactly once, and not at the start or end."
              value={draft.body}
              onChange={(body) => set({ body })}
              maxLength={TEMPLATE_LIMITS.body}
              rows={8}
              lang="es"
            />
            <TextInput
              label="Example business name"
              hint="Meta's reviewers see it in place of the variable."
              value={draft.example}
              onChange={(example) => set({ example })}
              maxLength={TEMPLATE_LIMITS.example}
            />
            <TextInput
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
          <MessagePreview content={draft} />
        </div>
      </Modal.Body>
      {/* Outside the body, so it is in sight wherever the fields are. */}
      {error && <Notices error={error} />}
      <Modal.Footer className="m-0 flex-wrap justify-end">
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
      </Modal.Footer>
    </form>
  );
}

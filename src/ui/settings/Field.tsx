"use client";

import { Description, Input, Label, TextField } from "@heroui/react";

/** The look of a field. Its ring is grey: the theme's focus colour is black. */
export const FIELD_INPUT =
  "rounded-lg border border-line bg-white text-sm text-ink shadow-none [--focus:#8f8f8a] data-[focused=true]:ring-1 focus:ring-1";
export const FIELD_LABEL = "text-xs font-normal text-soft";

/** HeroUI's text field with its label, as the panel's forms use it. */
export function Field({
  label,
  value,
  onChange,
  hint,
  required,
  ...input
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
} & Omit<
  React.ComponentProps<typeof Input>,
  "value" | "onChange" | "className"
>) {
  return (
    <TextField
      fullWidth
      className="gap-1"
      value={value}
      onChange={onChange}
      isRequired={required}
    >
      <Label className={FIELD_LABEL}>{label}</Label>
      <Input {...input} className={FIELD_INPUT} />
      {hint && <Description className="text-xs text-soft">{hint}</Description>}
    </TextField>
  );
}

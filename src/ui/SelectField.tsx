"use client";

import { Label, ListBox, Select, Spinner } from "@heroui/react";

/** HeroUI's select with its label, as the panel's forms use it. */
export function SelectField({
  label,
  value,
  options,
  onChange,
  isDisabled,
  saving = false,
  className = "",
}: {
  label: string;
  value: string;
  /** Value and text of each choice. No value may be empty. */
  options: Array<[string, string]>;
  onChange: (value: string) => void;
  isDisabled?: boolean;
  /** Shows a spinner beside the label. */
  saving?: boolean;
  /** For the button that opens the list. */
  className?: string;
}) {
  return (
    <Select
      fullWidth
      className="min-w-0 gap-1"
      value={value}
      isDisabled={isDisabled}
      onChange={(next) => {
        if (next !== null) onChange(String(next));
      }}
    >
      <Label className="flex items-center gap-2 text-xs font-normal text-soft">
        <span>{label}</span>
        {saving && <Spinner size="sm" color="current" className="size-3" />}
      </Label>
      <Select.Trigger
        className={`min-w-0 items-center rounded-lg border border-line bg-white py-2 text-sm text-ink shadow-none ${className}`}
      >
        {/* A long choice must not widen a phone. */}
        <Select.Value className="min-w-0 truncate text-sm" />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map(([option, text]) => (
            <ListBox.Item key={option} id={option} textValue={text}>
              <span className="min-w-0 wrap-anywhere">{text}</span>
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

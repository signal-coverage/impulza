"use client";

import { SelectField } from "@/src/ui/SelectField";

// A select's value cannot be empty, and no category or zone is called this.
const ALL = "__all__";

export function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  /** Value and text of each choice, besides "All". */
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <SelectField
      label={label}
      value={value || ALL}
      options={[[ALL, "All"], ...options]}
      onChange={(next) => onChange(next === ALL ? "" : next)}
    />
  );
}

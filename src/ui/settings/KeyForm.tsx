"use client";

import { Button } from "@heroui/react";
import { useState } from "react";
import {
  keyFormat,
  MAX_KEY_LENGTH,
  type KeyFormat,
  type ServiceKey,
} from "@/src/domain/serviceKey";
import { PendingButton } from "@/src/ui/loading/PendingButton";

/**
 * How each kind is typed. A secret is hidden, and "new-password" keeps the
 * browser from filling in a password of its own.
 */
const INPUTS: Record<KeyFormat, React.InputHTMLAttributes<HTMLInputElement>> = {
  secret: { type: "password", autoComplete: "new-password" },
  phrase: { type: "password", autoComplete: "new-password" },
  id: { type: "text", inputMode: "numeric", autoComplete: "off" },
  email: { type: "email", autoComplete: "off" },
  sender: { type: "text", autoComplete: "off" },
};

/** Takes a new value. There is never an old one to show. */
export function KeyForm({
  name,
  pending,
  onSave,
  onCancel,
}: {
  name: ServiceKey;
  pending: boolean;
  onSave: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState("");

  return (
    <form
      className="flex flex-wrap items-center gap-2 pb-1"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(value);
      }}
    >
      <input
        {...INPUTS[keyFormat(name)]}
        aria-label={name}
        required
        autoFocus
        spellCheck={false}
        maxLength={MAX_KEY_LENGTH}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="w-full rounded-lg sm:w-auto sm:flex-1 border border-line bg-white px-3 py-1.5 text-sm text-ink"
      />
      <PendingButton
        type="submit"
        size="sm"
        variant="primary"
        className="rounded-lg"
        pending={pending}
      >
        Save
      </PendingButton>
      <Button
        size="sm"
        variant="tertiary"
        className="rounded-lg"
        isDisabled={pending}
        onPress={onCancel}
      >
        Cancel
      </Button>
    </form>
  );
}

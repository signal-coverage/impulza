"use client";

import { Button, InputGroup, TextField } from "@heroui/react";
import { useState } from "react";
import {
  KEY_LABELS,
  keyFormat,
  MAX_KEY_LENGTH,
  type KeyFormat,
  type ServiceKey,
} from "@/src/domain/serviceKey";
import { EyeIcon, EyeOffIcon } from "@/src/ui/icons";
import { PendingButton } from "@/src/ui/loading/PendingButton";

/** The keyboard a phone shows for the kinds that need their own. */
const KEYBOARDS: Partial<Record<KeyFormat, "email">> = {
  email: "email",
};

/**
 * Takes a new value, hidden unless asked for. There is never an old one to
 * show. With `onCancel` it was opened to replace a saved one. A suggestion is
 * something the app already knows: it starts readable, and is only saved if
 * Set is pressed.
 */
export function KeyForm({
  name,
  pending,
  disabled = false,
  suggestion,
  onSave,
  onCancel,
}: {
  name: ServiceKey;
  pending: boolean;
  /** Nothing can be saved. */
  disabled?: boolean;
  suggestion?: string;
  onSave: (value: string) => void;
  onCancel?: () => void;
}) {
  // Null until touched, so a suggestion that arrives late still shows.
  const [typed, setTyped] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<boolean | null>(null);
  const value = typed ?? suggestion ?? "";
  const shown = revealed ?? Boolean(suggestion);
  const label = KEY_LABELS[name];

  return (
    <form
      className="flex items-center gap-2 pb-1"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(value);
      }}
    >
      <TextField
        aria-label={label}
        type={shown ? "text" : "password"}
        value={value}
        onChange={(next) => {
          // Editing a suggestion leaves it as readable as it was.
          setRevealed(shown);
          setTyped(next);
        }}
        isRequired
        isDisabled={disabled}
        autoFocus={Boolean(onCancel)}
        className="min-w-0 flex-1"
      >
        <InputGroup
          fullWidth
          className="rounded-lg border border-line bg-white"
        >
          <InputGroup.Input
            // Keeps the browser from filling in a password of its own.
            autoComplete="new-password"
            // While shown it is a text input: keep the phone from editing it.
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode={KEYBOARDS[keyFormat(name)]}
            maxLength={MAX_KEY_LENGTH}
            // It grows from nothing: its default width would overflow a phone.
            className="w-0"
          />
          <InputGroup.Suffix className="pe-1">
            <Button
              isIconOnly
              size="sm"
              variant="ghost"
              className="rounded-lg"
              isDisabled={disabled}
              aria-label={`${shown ? "Hide" : "Show"} ${label}`}
              onPress={() => setRevealed(!shown)}
            >
              {shown ? (
                <EyeOffIcon className="size-4" />
              ) : (
                <EyeIcon className="size-4" />
              )}
            </Button>
          </InputGroup.Suffix>
        </InputGroup>
      </TextField>
      <PendingButton
        type="submit"
        size="sm"
        variant="primary"
        className="rounded-lg"
        aria-label={`Set ${label}`}
        isDisabled={disabled}
        pending={pending}
      >
        Set
      </PendingButton>
      {onCancel && (
        <Button
          size="sm"
          variant="tertiary"
          className="rounded-lg"
          isDisabled={pending}
          onPress={onCancel}
        >
          Cancel
        </Button>
      )}
    </form>
  );
}

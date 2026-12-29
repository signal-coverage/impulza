"use client";

import { Button, Checkbox } from "@heroui/react";
import { PendingButton } from "@/src/ui/loading/PendingButton";

export interface BulkProgress {
  verb: "Deleting" | "Marking lost";
  done: number;
  total: number;
}

/** Select all, what is selected, and what can be done with it. */
export function SelectionBar({
  total,
  shown,
  selected,
  losable,
  all,
  some,
  ready,
  progress,
  onAll,
  onClear,
  onMarkLost,
  onDelete,
}: {
  /** How many match, on screen or not. */
  total: number;
  shown: number;
  selected: number;
  /** How many of the selected can be marked lost. */
  losable: number;
  all: boolean;
  some: boolean;
  /** Whether the matching businesses are known. */
  ready: boolean;
  /** Set while an action runs. */
  progress: BulkProgress | null;
  onAll: (on: boolean) => void;
  onClear: () => void;
  onMarkLost: () => void;
  onDelete: () => void;
}) {
  const busy = progress !== null;
  const skipped = selected - losable;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <Checkbox
        isSelected={all}
        isIndeterminate={some}
        isDisabled={!ready || total === 0 || busy}
        onChange={onAll}
      >
        <Checkbox.Content className="text-sm font-medium">
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          {ready ? `Select all ${total} matching` : "Select all matching"}
        </Checkbox.Content>
      </Checkbox>
      {total > shown && selected === 0 && (
        <p className="text-xs text-soft">
          Every business this tab, search and filters match, including those not
          shown yet.
        </p>
      )}
      {selected > 0 && (
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <p role="status" className="text-sm">
            {progress
              ? `${progress.verb} ${Math.min(progress.done + 1, progress.total)} of ${progress.total}...`
              : `${selected} selected`}
          </p>
          {skipped > 0 && !busy && (
            <p className="text-xs text-soft">
              {skipped} cannot be marked lost from{" "}
              {skipped === 1 ? "its" : "their"} state.
            </p>
          )}
          <PendingButton
            variant="outline"
            size="sm"
            className="rounded-lg"
            pending={progress?.verb === "Marking lost"}
            isDisabled={losable === 0 || busy}
            onPress={onMarkLost}
          >
            {`Mark ${losable} lost`}
          </PendingButton>
          <PendingButton
            variant="danger-soft"
            size="sm"
            className="rounded-lg"
            pending={progress?.verb === "Deleting"}
            isDisabled={busy}
            onPress={onDelete}
          >
            {`Delete ${selected}`}
          </PendingButton>
          <Button variant="ghost" size="sm" isDisabled={busy} onPress={onClear}>
            Clear
          </Button>
        </div>
      )}
    </div>
  );
}

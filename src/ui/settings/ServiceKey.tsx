"use client";

import { Button } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { KEY_LABELS, type ServiceKey } from "@/src/domain/serviceKey";
import type { VariableStatus } from "@/src/server/env";
import { ConfirmDialog } from "@/src/ui/ConfirmDialog";
import { Notices } from "@/src/ui/Notices";
import { KeyForm } from "@/src/ui/settings/KeyForm";
import { useTRPC } from "@/src/ui/trpc";

type App = NonNullable<VariableStatus["app"]>;

const PROBLEMS = {
  UNREADABLE: "Saved, cannot be read",
  NO_MASTER_KEY: "Saved, not in use",
};

function stateOf(set: boolean, app: App, missing: string): string {
  if (app.problem) return PROBLEMS[app.problem];
  if (app.saved) return "Saved";
  return set ? "Set in deployment" : missing;
}

/** A key the user types here: set, replace or remove it. Never read it. */
export function ServiceKeyLine({
  variable,
  app,
  missing,
  blocked,
  suggestion,
  setup,
}: {
  variable: VariableStatus;
  app: App;
  missing: string;
  /** Why nothing can be saved, or null. */
  blocked: string | null;
  /** What the input starts with while nothing is saved. */
  suggestion?: string;
  /** On the setup page: whether it is required, and what it is for. */
  setup?: { required: boolean; hint: string };
}) {
  const name = variable.name as ServiceKey;
  const label = KEY_LABELS[name];
  const trpc = useTRPC();
  const save = useMutation(trpc.keys.save.mutationOptions());
  const remove = useMutation(trpc.keys.remove.mutationOptions());
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);

  const close = () => {
    save.reset();
    setEditing(false);
  };

  // A required key has to be saved: the deployment's does not count.
  const needed = Boolean(setup?.required) && !app.saved;
  const set = variable.set && !needed;
  // On the setup page only a required key is ever "Missing".
  const unset = setup ? (setup.required ? "Missing" : "Not set") : missing;

  return (
    <li data-key={name} className="grid gap-2 rounded-lg bg-paper px-3 py-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="mr-auto text-xs font-medium wrap-anywhere">
          {label}
        </span>{" "}
        {setup && (
          <span
            className={`rounded-full border px-2 text-xs ${setup.required ? "border-ink font-medium" : "border-line text-soft"}`}
          >
            {setup.required ? "Required" : "Optional"}
          </span>
        )}{" "}
        <span
          className={`text-xs ${set && !app.problem ? "font-medium" : "text-soft"}`}
        >
          {stateOf(set, app, unset)}
        </span>
        {app.saved && !editing && (
          <span className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              className="rounded-lg bg-white"
              isDisabled={blocked !== null}
              aria-label={`Replace ${label}`}
              onPress={() => {
                remove.reset();
                setEditing(true);
              }}
            >
              Replace
            </Button>
            <Button
              size="sm"
              variant="tertiary"
              className="rounded-lg"
              aria-label={`Remove ${label}`}
              onPress={() => {
                remove.reset();
                setRemoving(true);
              }}
            >
              Remove
            </Button>
          </span>
        )}
      </div>
      {setup && <p className="text-xs text-soft">{setup.hint}</p>}
      {/* Open from the start while nothing is saved. */}
      {(editing || !app.saved) && (
        <KeyForm
          name={name}
          pending={save.isPending}
          disabled={blocked !== null}
          suggestion={app.saved ? undefined : suggestion}
          onCancel={editing ? close : undefined}
          onSave={(value) => save.mutate({ name, value }, { onSuccess: close })}
        />
      )}
      <Notices error={save.error?.message ?? remove.error?.message} />
      <ConfirmDialog
        isOpen={removing}
        heading={`Remove ${label}?`}
        confirmLabel="Remove"
        danger
        pending={remove.isPending}
        onClose={() => setRemoving(false)}
        onConfirm={() =>
          remove.mutate({ name }, { onSettled: () => setRemoving(false) })
        }
      >
        <p>
          The saved value is deleted and cannot be shown or recovered. If the
          deployment has its own, that one is used instead.
        </p>
      </ConfirmDialog>
    </li>
  );
}

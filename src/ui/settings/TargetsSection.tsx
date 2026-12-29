"use client";

import { Spinner, Switch } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { formatShortDate } from "@/src/ui/format";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { Panel } from "@/src/ui/Panel";
import { Field } from "@/src/ui/settings/Field";
import { useTRPC } from "@/src/ui/trpc";

export function TargetsSection() {
  const trpc = useTRPC();
  const targets = useQuery(trpc.targets.list.queryOptions());
  const add = useMutation(trpc.targets.add.mutationOptions());
  const toggle = useMutation(trpc.targets.toggle.mutationOptions());
  const remove = useMutation(trpc.targets.remove.mutationOptions());
  const [category, setCategory] = useState("");
  const [zone, setZone] = useState("");
  const error = (targets.error ?? add.error ?? toggle.error ?? remove.error)
    ?.message;

  return (
    <Panel
      title="Search queue"
      description="Each run takes the active target searched longest ago. Write categories in Spanish."
    >
      <Notices error={error} />
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate(
            { category, zone },
            {
              onSuccess: () => {
                setCategory("");
                setZone("");
              },
            },
          );
        }}
      >
        <Field
          label="Category"
          value={category}
          onChange={setCategory}
          placeholder="panadería"
          required
        />
        <Field
          label="Zone"
          value={zone}
          onChange={setZone}
          placeholder="Palermo"
          required
        />
        <PendingButton
          type="submit"
          variant="primary"
          className="rounded-lg"
          pending={add.isPending}
        >
          Add target
        </PendingButton>
      </form>

      {!targets.data && !targets.error && (
        <ListSkeleton label="Loading the search queue" rows={3} />
      )}

      <ul className="divide-y divide-line">
        {targets.data?.map((target) => {
          const toggling =
            toggle.isPending && toggle.variables.id === target.id;
          const removing =
            remove.isPending && remove.variables.id === target.id;
          return (
            <li
              key={target.id}
              className="flex items-center gap-3 py-2 text-sm"
            >
              <span className="flex-1">
                {target.category} · {target.zone}
                <span className="block text-xs text-soft">
                  {target.lastRunAt
                    ? `Last searched ${formatShortDate(target.lastRunAt)}`
                    : "Never searched"}
                </span>
              </span>
              {toggling && (
                <span role="status" className="flex items-center text-soft">
                  <Spinner size="sm" color="current" />
                  <span className="sr-only">
                    Saving {target.category} in {target.zone}
                  </span>
                </span>
              )}
              <Switch
                aria-label={`Search ${target.category} in ${target.zone}`}
                isSelected={target.active}
                isDisabled={toggling || removing}
                onChange={(active) => toggle.mutate({ id: target.id, active })}
              >
                <Switch.Content>
                  <Switch.Control>
                    <Switch.Thumb />
                  </Switch.Control>
                </Switch.Content>
              </Switch>
              <PendingButton
                variant="ghost"
                size="sm"
                aria-label={`Remove ${target.category} in ${target.zone}`}
                pending={removing}
                onPress={() => remove.mutate({ id: target.id })}
              >
                Remove
              </PendingButton>
            </li>
          );
        })}
        {targets.data?.length === 0 && (
          <li className="py-2 text-sm text-soft">No targets yet.</li>
        )}
      </ul>
    </Panel>
  );
}

"use client";

import { Button, Skeleton, Spinner, Switch } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import type { Filters } from "@/src/domain/pipeline";
import { nextTargets } from "@/src/domain/targets";
import { formatShortDate } from "@/src/ui/format";
import { CloseIcon, PlusIcon } from "@/src/ui/icons";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import { AddTargetForm } from "@/src/ui/pipeline/AddTargetForm";
import { isPicked, pickTarget } from "@/src/ui/pipeline/view";
import { useTRPC, type Outputs } from "@/src/ui/trpc";

type Target = Outputs["targets"]["list"][number];

function searched({ active, lastRunAt }: Target): string {
  const last = lastRunAt
    ? `Last searched ${formatShortDate(lastRunAt)}`
    : "Never searched";
  return active ? last : `Paused · ${last}`;
}

/** What comes next in the queue, so "Find businesses" is no surprise. */
function NextSearch({ targets }: { targets: Target[] }) {
  const next = nextTargets(targets)[0];
  return (
    <p className="text-xs text-soft">
      Next search:{" "}
      {next
        ? `${next.category} · ${next.zone}`
        : "none, every target is paused"}
    </p>
  );
}

function TargetSkeletons() {
  return (
    <div aria-busy="true" className="flex gap-2 overflow-hidden">
      <p role="status" className="sr-only">
        Loading the targets
      </p>
      {[0, 1, 2].map((target) => (
        <Skeleton key={target} className="h-12 w-56 shrink-0 rounded-lg" />
      ))}
    </div>
  );
}

/** The targets the search takes turns on. Picking one shows its businesses. */
export function SearchQueue({
  filters,
  onFilters,
}: {
  filters: Filters;
  onFilters: (filters: Filters) => void;
}) {
  const trpc = useTRPC();
  const query = useQuery(trpc.targets.list.queryOptions());
  /** Absent until they arrive. */
  const targets = query.data;
  const error = query.error?.message;
  // Only targets with a location have anything to ask Google about.
  const zones = useQuery(
    trpc.targets.zones.queryOptions(undefined, {
      enabled: targets?.some((target) => target.zonePlaceId) ?? false,
    }),
  );
  const labelOf = ({ zonePlaceId }: Target) =>
    zonePlaceId ? zones.data?.[zonePlaceId] : undefined;
  const toggle = useMutation(trpc.targets.toggle.mutationOptions());
  const remove = useMutation(trpc.targets.remove.mutationOptions());
  const [adding, setAdding] = useState(false);
  const formId = useId();

  return (
    // min-w-0: the targets scroll inside instead of widening the page.
    <section
      aria-label="Targets"
      className="grid min-w-0 grid-cols-1 gap-2 rounded-xl border border-line p-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
          <h2 className="text-sm font-medium">Targets</h2>
          {targets && targets.length > 0 && <NextSearch targets={targets} />}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 gap-2 rounded-lg"
          aria-expanded={adding}
          aria-controls={formId}
          onPress={() => setAdding(!adding)}
        >
          <PlusIcon className="size-3.5" />
          New target
        </Button>
      </div>

      <Notices error={error ?? (toggle.error ?? remove.error)?.message} />
      <AddTargetForm id={formId} hidden={!adding} />

      {!targets && !error && <TargetSkeletons />}
      {targets?.length === 0 && (
        <p className="text-sm text-soft">No targets yet.</p>
      )}
      {targets && targets.length > 0 && (
        // One row to swipe on a phone, wrapped where there is room.
        <ul
          aria-label="Search targets"
          className="flex gap-2 overflow-x-auto p-0.5 md:flex-wrap"
        >
          {targets.map((target) => {
            const toggling =
              toggle.isPending && toggle.variables.id === target.id;
            const removing =
              remove.isPending && remove.variables.id === target.id;
            const picked = isPicked(filters, target);
            const radius = target.radiusKm;
            const name = `${target.category} in ${target.zone}${radius ? ` within ${radius} km` : ""}`;
            const label = labelOf(target);
            return (
              <li
                key={target.id}
                className={`flex shrink-0 items-center gap-2 rounded-lg border py-1 pr-1 pl-3 transition-colors ${picked ? "border-ink bg-paper" : "border-line"}`}
              >
                <button
                  type="button"
                  aria-pressed={picked}
                  title="Show its businesses"
                  onClick={() => onFilters(pickTarget(filters, target))}
                  className="cursor-pointer text-left"
                >
                  <span className="block text-sm font-medium">
                    {target.category} · {target.zone}
                    {radius ? ` · ${radius} km` : ""}
                  </span>
                  {label && (
                    <span
                      className="block max-w-60 truncate text-xs text-soft"
                      title={label}
                    >
                      {label}
                    </span>
                  )}
                  <span className="block text-xs text-soft">
                    {searched(target)}
                  </span>
                </button>
                {toggling && (
                  <span role="status" className="flex items-center text-soft">
                    <Spinner size="sm" color="current" />
                    <span className="sr-only">Saving {name}</span>
                  </span>
                )}
                <Switch
                  size="sm"
                  aria-label={`Search ${name}`}
                  isSelected={target.active}
                  isDisabled={toggling || removing}
                  onChange={(active) =>
                    toggle.mutate({ id: target.id, active })
                  }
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
                  isIconOnly
                  aria-label={`Remove ${name}`}
                  pending={removing}
                  icon={<CloseIcon className="size-3.5" />}
                  onPress={() => remove.mutate({ id: target.id })}
                />
              </li>
            );
          })}
        </ul>
      )}
      {targets?.some(labelOf) && (
        <p className="text-right text-xs text-soft">Places from Google Maps</p>
      )}
    </section>
  );
}

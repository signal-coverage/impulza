"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { BusinessMatch } from "@/src/application/businessViews";
import { DeleteConsequences } from "@/src/ui/business/DeleteConsequences";
import { ConfirmDialog } from "@/src/ui/ConfirmDialog";
import {
  describeBulk,
  runBulk,
  summarize,
  type BulkResult,
} from "@/src/ui/pipeline/bulk";
import {
  SelectionBar,
  type BulkProgress,
} from "@/src/ui/pipeline/SelectionBar";
import { useTRPCClient } from "@/src/ui/trpc";

type Action = "delete" | "lost";

export type BulkReport = ReturnType<typeof describeBulk>;

/** The selection bar of the list, its confirmations and the runs behind them. */
export function BulkActions({
  matching,
  ready,
  shown,
  selected,
  onSelected,
  onReport,
  onBusy,
}: {
  matching: BusinessMatch[];
  ready: boolean;
  shown: number;
  selected: ReadonlySet<string>;
  onSelected: (next: Set<string>) => void;
  onReport: (report: BulkReport | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const client = useTRPCClient();
  const summary = summarize(matching, selected);
  // What was confirmed stays as it was, even if the list moves meanwhile.
  const [asked, setAsked] = useState<{
    action: Action;
    items: BusinessMatch[];
  } | null>(null);
  const [progress, setProgress] = useState<BulkProgress | null>(null);

  // One mutation for the whole run, so the screen is refreshed only once.
  const run = useMutation({
    mutationFn: ({ action, items }: NonNullable<typeof asked>) => {
      const verb = action === "delete" ? "Deleting" : "Marking lost";
      return runBulk(
        items,
        (id) =>
          action === "delete"
            ? client.business.remove.mutate({ id, confirm: true })
            : client.business.markLost.mutate({ id }),
        (done) => setProgress({ verb, done, total: items.length }),
      );
    },
    onSuccess: (result: BulkResult, { action }) => {
      // Only what failed stays selected, ready to try again.
      onSelected(new Set(result.failed.map((failure) => failure.id)));
      onReport(
        describeBulk(action === "delete" ? "Deleted" : "Marked lost", result),
      );
    },
    onSettled: () => {
      setProgress(null);
      setAsked(null);
      onBusy(false);
    },
  });

  const ask = (action: Action) => {
    onReport(null);
    setAsked({
      action,
      items: action === "delete" ? summary.chosen : summary.losable,
    });
  };
  const confirm = () => {
    if (!asked) return;
    onBusy(true);
    run.mutate(asked);
  };

  const count = asked?.items.length ?? 0;
  const noun = count === 1 ? "business" : "businesses";
  // Recounted from what was confirmed, not from the current selection.
  const atStake = summarize(
    asked?.items ?? [],
    new Set(asked?.items.map((item) => item.id)),
  );

  return (
    <>
      <SelectionBar
        total={matching.length}
        shown={shown}
        selected={summary.chosen.length}
        losable={summary.losable.length}
        all={summary.all}
        some={summary.some}
        ready={ready}
        progress={progress}
        onAll={(on) =>
          onSelected(new Set(on ? matching.map((match) => match.id) : []))
        }
        onClear={() => onSelected(new Set())}
        onMarkLost={() => ask("lost")}
        onDelete={() => ask("delete")}
      />
      <ConfirmDialog
        isOpen={asked?.action === "delete"}
        heading={`Delete ${count} ${noun}?`}
        confirmLabel={`Delete ${count} for good`}
        danger
        pending={run.isPending}
        onConfirm={confirm}
        onClose={() => setAsked(null)}
      >
        <DeleteConsequences
          count={count}
          undelivered={atStake.undelivered}
          payable={atStake.payable}
        />
        {progress && (
          <p role="status" className="font-medium">
            Deleting {Math.min(progress.done + 1, progress.total)} of{" "}
            {progress.total}...
          </p>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        isOpen={asked?.action === "lost"}
        heading={`Mark ${count} ${noun} lost?`}
        confirmLabel={`Mark ${count} lost`}
        pending={run.isPending}
        onConfirm={confirm}
        onClose={() => setAsked(null)}
      >
        <p>
          They leave the pipeline and any chat taken over is released. A
          business that writes again goes back to the conversation.
        </p>
      </ConfirmDialog>
    </>
  );
}

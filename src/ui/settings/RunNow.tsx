"use client";

import { useMutation } from "@tanstack/react-query";
import { describeRun } from "@/src/ui/format";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { MissingKeys } from "@/src/ui/MissingKeys";
import { Notices } from "@/src/ui/Notices";
import { useTRPC } from "@/src/ui/trpc";
import { useMissing } from "@/src/ui/useMissing";

export function RunNow({ paused }: { paused: boolean }) {
  const trpc = useTRPC();
  const run = useMutation(trpc.run.dailyNow.mutationOptions());
  const missing = useMissing();
  // The top of the section says what sending lacks.
  const off = missing("send").length > 0;

  return (
    <div className="grid gap-2 border-t border-line pt-4">
      <PendingButton
        variant="outline"
        className="justify-self-start rounded-lg"
        pending={run.isPending}
        isDisabled={off || paused}
        onPress={() => run.mutate()}
      >
        {run.isPending ? "Sending..." : "Send today's messages"}
      </PendingButton>
      <MissingKeys capability="search" names={missing("search")} />
      <Notices
        error={run.error?.message}
        notice={run.data ? describeRun(run.data) : null}
      />
    </div>
  );
}

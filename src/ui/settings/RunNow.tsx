"use client";

import { useMutation } from "@tanstack/react-query";
import { describeRun } from "@/src/ui/format";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import { useTRPC } from "@/src/ui/trpc";

export function RunNow({ paused }: { paused: boolean }) {
  const trpc = useTRPC();
  const run = useMutation(trpc.run.dailyNow.mutationOptions());

  return (
    <div className="grid gap-2 border-t border-line pt-4">
      <PendingButton
        variant="outline"
        className="justify-self-start rounded-lg"
        pending={run.isPending}
        isDisabled={paused}
        onPress={() => run.mutate()}
      >
        {run.isPending ? "Sending..." : "Send today's messages"}
      </PendingButton>
      <Notices
        error={run.error?.message}
        notice={run.data ? describeRun(run.data) : null}
      />
    </div>
  );
}

"use client";

import { Button } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { describeRun } from "@/src/ui/format";
import { Notices } from "@/src/ui/Notices";
import { useTRPC } from "@/src/ui/trpc";

export function RunNow({ paused }: { paused: boolean }) {
  const trpc = useTRPC();
  const run = useMutation(trpc.run.dailyNow.mutationOptions());

  return (
    <div className="grid gap-2 border-t border-line pt-4">
      <Button
        variant="outline"
        className="justify-self-start rounded-lg"
        isDisabled={paused || run.isPending}
        onPress={() => run.mutate()}
      >
        {run.isPending ? "Sending..." : "Send today's messages"}
      </Button>
      <Notices
        error={run.error?.message}
        notice={run.data ? describeRun(run.data) : null}
      />
    </div>
  );
}

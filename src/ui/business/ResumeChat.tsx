"use client";

import { Button } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { Notices } from "@/src/ui/Notices";
import { useTRPC, type Outputs } from "@/src/ui/trpc";

/** For a client who had replied and whose 24 hour window closed. */
export function ResumeChat({
  id,
  state,
  handoff,
}: {
  id: string;
  state: Outputs["business"]["get"]["resume"];
  handoff: boolean;
}) {
  const trpc = useTRPC();
  const resume = useMutation(trpc.business.resume.mutationOptions());
  if (!state) return null;

  return (
    <div className="grid gap-2 border-t border-line pt-4">
      <p className="text-xs text-soft">
        The 24 hour window is closed, so free text is refused. You can send the
        approved resume template, once until the client writes again.
        {handoff &&
          " The chat is yours: Zoe will not answer them unless you release it."}
      </p>
      <Button
        variant="outline"
        className="justify-self-start rounded-lg"
        isDisabled={state === "USED" || resume.isPending}
        onPress={() => resume.mutate({ id })}
      >
        Resume chat
      </Button>
      {state === "USED" && (
        <p className="text-xs font-medium">
          Already sent. Waiting for the client to write.
        </p>
      )}
      <Notices error={resume.error?.message} />
    </div>
  );
}

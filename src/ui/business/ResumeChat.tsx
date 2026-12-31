"use client";

import { useMutation } from "@tanstack/react-query";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import { useTRPC, type Outputs } from "@/src/ui/trpc";
import { useMissing } from "@/src/ui/useMissing";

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
  // The reply box below says what is missing.
  const off = useMissing()("send").length > 0;
  if (!state) return null;

  return (
    <div className="grid gap-2 border-t border-line pt-4">
      <p className="text-xs text-soft">
        The 24 hour window is closed, so free text is refused. You can send the
        approved resume template, once until the client writes again.
        {handoff &&
          " The chat is yours: Zoe will not answer them unless you release it."}
      </p>
      <PendingButton
        variant="outline"
        className="justify-self-start rounded-lg"
        pending={resume.isPending}
        isDisabled={off || state === "USED"}
        onPress={() => resume.mutate({ id })}
      >
        Resume chat
      </PendingButton>
      {state === "USED" && (
        <p className="text-xs font-medium">
          Already sent. Waiting for the client to write.
        </p>
      )}
      <Notices error={resume.error?.message} />
    </div>
  );
}

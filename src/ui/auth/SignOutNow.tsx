"use client";

import { useClerk } from "@clerk/nextjs";
import { useState } from "react";
import { PendingButton } from "@/src/ui/loading/PendingButton";

type State = "idle" | "leaving" | "failed";

export function SignOutPrompt({
  state,
  onPress,
}: {
  state: State;
  onPress: () => void;
}) {
  return (
    <div className="grid gap-2 justify-self-start">
      <PendingButton
        variant="primary"
        className="rounded-lg"
        pending={state === "leaving"}
        onPress={onPress}
      >
        Sign out
      </PendingButton>
      {state === "failed" && (
        <p role="alert" className="text-xs font-medium">
          Could not sign out. Try again.
        </p>
      )}
    </div>
  );
}

/** The way out for whoever signed in and may not use the panel. */
export function SignOutNow() {
  const { signOut } = useClerk();
  const [state, setState] = useState<State>("idle");
  return (
    <SignOutPrompt
      state={state}
      onPress={() => {
        setState("leaving");
        signOut({ redirectUrl: "/sign-in" }).catch(() => setState("failed"));
      }}
    />
  );
}

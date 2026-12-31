"use client";

import { useClerk } from "@clerk/nextjs";
import { useState } from "react";
import { PendingButton } from "@/src/ui/loading/PendingButton";

type State = "idle" | "leaving" | "failed";

export function SignOutPrompt({
  state,
  variant = "primary",
  onPress,
}: {
  state: State;
  /** Tertiary where it is not the main thing to do. */
  variant?: "primary" | "tertiary";
  onPress: () => void;
}) {
  return (
    <div className="grid gap-2 justify-self-start">
      <PendingButton
        variant={variant}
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

/** The way out for whoever signed in and cannot use the panel, or not yet. */
export function SignOutNow({ variant }: { variant?: "primary" | "tertiary" }) {
  const { signOut } = useClerk();
  const [state, setState] = useState<State>("idle");
  return (
    <SignOutPrompt
      state={state}
      variant={variant}
      onPress={() => {
        setState("leaving");
        signOut({ redirectUrl: "/sign-in" }).catch(() => setState("failed"));
      }}
    />
  );
}

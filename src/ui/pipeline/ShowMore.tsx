"use client";

import { PendingButton } from "@/src/ui/loading/PendingButton";

export function ShowMore({
  list,
  isDisabled,
  pending,
  onPress,
}: {
  /** Names the list for screen readers. */
  list: string;
  isDisabled: boolean;
  /** The next items were asked for and are on their way. */
  pending: boolean;
  onPress: () => void;
}) {
  return (
    <PendingButton
      variant="outline"
      size="sm"
      className="self-center rounded-lg"
      aria-label={`Show more in ${list}`}
      isDisabled={isDisabled && !pending}
      pending={pending}
      onPress={onPress}
    >
      Show more
    </PendingButton>
  );
}

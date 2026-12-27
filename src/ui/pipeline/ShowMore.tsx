"use client";

import { Button } from "@heroui/react";

export function ShowMore({
  list,
  isDisabled,
  onPress,
}: {
  /** Names the list for screen readers. */
  list: string;
  isDisabled: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="self-center rounded-lg"
      aria-label={`Show more in ${list}`}
      isDisabled={isDisabled}
      onPress={onPress}
    >
      Show more
    </Button>
  );
}

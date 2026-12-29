"use client";

import { Button, Spinner } from "@heroui/react";
import type { ComponentProps, ReactNode } from "react";

/**
 * A button for something that takes a while. While `pending` it shows a spinner
 * where its icon was and takes no more presses.
 */
export function PendingButton({
  pending,
  icon,
  children,
  className = "",
  ...props
}: Omit<ComponentProps<typeof Button>, "isPending" | "children"> & {
  pending: boolean;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Button {...props} isPending={pending} className={`gap-2 ${className}`}>
      {pending ? <Spinner size="sm" color="current" /> : icon}
      {children}
    </Button>
  );
}

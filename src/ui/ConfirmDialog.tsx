"use client";

import { AlertDialog, Button } from "@heroui/react";
import { PendingButton } from "@/src/ui/loading/PendingButton";

/** Asks before doing something, and stays open while it is being done. */
export function ConfirmDialog({
  isOpen,
  heading,
  confirmLabel,
  danger = false,
  pending,
  onConfirm,
  onClose,
  children,
}: {
  isOpen: boolean;
  heading: string;
  confirmLabel: string;
  danger?: boolean;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <AlertDialog.Backdrop
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <AlertDialog.Container>
        <AlertDialog.Dialog className="sm:max-w-md">
          <AlertDialog.Header>
            <AlertDialog.Heading>{heading}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body className="grid gap-3 text-sm">
            {children}
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button
              variant="tertiary"
              className="rounded-lg"
              isDisabled={pending}
              onPress={onClose}
            >
              Cancel
            </Button>
            <PendingButton
              variant={danger ? "danger" : "primary"}
              className="rounded-lg"
              pending={pending}
              onPress={onConfirm}
            >
              {confirmLabel}
            </PendingButton>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}

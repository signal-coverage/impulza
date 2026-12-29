"use client";

import { AlertDialog, Button } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { DeleteConsequences } from "@/src/ui/business/DeleteConsequences";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Notices } from "@/src/ui/Notices";
import { useTRPC, type Outputs } from "@/src/ui/trpc";

type Detail = Outputs["business"]["get"];

/** Deleting cannot be undone, so the owner reads what is lost and confirms. */
export function DeleteBusiness({
  detail,
  onDeleted,
}: {
  detail: Detail;
  onDeleted: () => void;
}) {
  const { business, name, order } = detail;
  const trpc = useTRPC();
  const [isOpen, setOpen] = useState(false);
  const remove = useMutation(
    trpc.business.remove.mutationOptions({ onSuccess: onDeleted }),
  );

  return (
    <AlertDialog isOpen={isOpen} onOpenChange={setOpen}>
      <Button variant="danger-soft" className="rounded-lg">
        Delete business
      </Button>
      <AlertDialog.Backdrop>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-md">
            <AlertDialog.Header>
              <AlertDialog.Heading>Delete {name}?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="grid gap-3 text-sm">
              <DeleteConsequences
                count={1}
                undelivered={order?.status === "PAID" ? 1 : 0}
                payable={order?.status === "PENDING" ? 1 : 0}
              />
              <Notices error={remove.error?.message} />
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" className="rounded-lg">
                Cancel
              </Button>
              <PendingButton
                variant="danger"
                className="rounded-lg"
                // Success navigates away: the spinner stays until it does.
                pending={remove.isPending || remove.isSuccess}
                onPress={() =>
                  remove.mutate({ id: business.id, confirm: true })
                }
              >
                Delete for good
              </PendingButton>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  );
}

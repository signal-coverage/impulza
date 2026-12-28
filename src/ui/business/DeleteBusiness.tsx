"use client";

import { AlertDialog, Button } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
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
              <p>
                This deletes their phone number, the conversation, their business
                data and photos, the previews and the site ZIP. Their preview and
                download links stop working. It cannot be undone.
              </p>
              <p>
                Their number stays on the opt-out list and the search will not
                bring this business back. Payment records are kept.
              </p>
              {order?.status === "PAID" && (
                <p className="font-medium text-danger">
                  They have paid and the site has not been delivered. If you
                  delete them, they will not get it.
                </p>
              )}
              {order?.status === "PENDING" && (
                <p className="font-medium text-danger">
                  A payment link you already sent can still be paid until it
                  expires.
                </p>
              )}
              <Notices error={remove.error?.message} />
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" className="rounded-lg">
                Cancel
              </Button>
              <Button
                variant="danger"
                className="rounded-lg"
                isDisabled={remove.isPending || remove.isSuccess}
                onPress={() =>
                  remove.mutate({ id: business.id, confirm: true })
                }
              >
                Delete for good
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  );
}

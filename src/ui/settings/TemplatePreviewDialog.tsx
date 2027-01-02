"use client";

import { Modal } from "@heroui/react";
import { languageLabel, templateLabel } from "@/src/domain/template";
import { MessagePreview } from "@/src/ui/settings/MessagePreview";
import type { Outputs } from "@/src/ui/trpc";

type Overview = Outputs["templates"]["get"];

interface Previewed {
  current: Overview["current"][number];
  /** The account's templates, when they could be read. */
  available?: Overview["available"];
}

/** What the template in use says: the content of its modal. */
export function TemplatePreview({ current, available }: Previewed) {
  const { name, language, text } = current;
  const listed = available?.find(
    (other) => other.name === name && other.language === language,
  );
  // Without the account's list, the text kept here is all there is.
  const content =
    listed?.content ??
    (text ? { header: "", body: text, footer: "", example: "" } : null);

  return (
    <>
      <Modal.Header>
        <Modal.Heading className="pr-8 text-base font-medium wrap-anywhere">
          Preview of {templateLabel(name)} ({languageLabel(language)})
        </Modal.Heading>
      </Modal.Header>
      {/* Focusable, so a long message scrolls by keyboard too. */}
      <Modal.Body tabIndex={0} className="m-0 p-1">
        {content ? (
          // Its full height is of this box, which grows with a long message.
          <div>
            <MessagePreview content={content} />
          </div>
        ) : (
          <p className="text-sm text-soft">
            The text of this template cannot be read from the account.
          </p>
        )}
      </Modal.Body>
    </>
  );
}

export function TemplatePreviewDialog({
  onClose,
  ...previewed
}: Previewed & { onClose: () => void }) {
  return (
    <Modal.Backdrop
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Modal.Container scroll="inside">
        <Modal.Dialog className="sm:max-w-md">
          <Modal.CloseTrigger />
          <TemplatePreview {...previewed} />
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

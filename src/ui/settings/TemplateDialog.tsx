"use client";

import { Modal } from "@heroui/react";
import { useState } from "react";
import { TemplateForm } from "@/src/ui/settings/TemplateForm";
import type { AccountTemplate } from "@/src/ui/settings/TemplateList";

/**
 * The template form in a modal. A click outside does not close it, so typed
 * text is not lost by accident, and nothing closes it while it saves.
 */
export function TemplateDialog({
  template,
  onSaved,
  onClose,
}: {
  template?: AccountTemplate;
  onSaved: (message: string) => void;
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);

  return (
    <Modal.Backdrop
      isOpen
      isDismissable={false}
      isKeyboardDismissDisabled={saving}
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <Modal.Container size="lg" className="sm:max-w-3xl">
        <Modal.Dialog className="flex max-h-full flex-col sm:max-w-3xl">
          {!saving && <Modal.CloseTrigger />}
          <TemplateForm
            template={template}
            onSaved={onSaved}
            onCancel={onClose}
            onSaving={setSaving}
          />
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

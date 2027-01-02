"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PlusIcon } from "@/src/ui/icons";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { MissingKeys } from "@/src/ui/MissingKeys";
import { Notices } from "@/src/ui/Notices";
import { Panel } from "@/src/ui/Panel";
import { SettingsPage } from "@/src/ui/settings/SettingsPage";
import { PURPOSES, TemplateChoices } from "@/src/ui/settings/TemplateChoices";
import { TemplateDialog } from "@/src/ui/settings/TemplateDialog";
import {
  templateKey,
  TemplateList,
  type AccountTemplate,
} from "@/src/ui/settings/TemplateList";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";
import { useMissing } from "@/src/ui/useMissing";

export function TemplatesView() {
  const trpc = useTRPC();
  const query = useQuery(trpc.templates.get.queryOptions());
  const overview = useAfterHydration(query.data);
  const choose = useMutation(trpc.templates.choose.mutationOptions());
  // "new", the template being edited, or nothing.
  const [open, setOpen] = useState<"new" | AccountTemplate | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const show = (next: typeof open) => {
    setSaved(null);
    setOpen(next);
  };
  const available = overview?.available;
  const missing = useMissing()("templates");
  const off = missing.length > 0;
  // Not ruled out until read: the button is off meanwhile anyway.
  const editable = overview?.editable !== false;
  const inUse: Record<string, string[]> = {};
  for (const item of overview?.current ?? []) {
    (inUse[templateKey(item)] ??= []).push(PURPOSES[item.purpose]);
  }

  return (
    <SettingsPage
      title="Templates"
      description="The WhatsApp messages Meta approves for reaching a business that has not written in the last 24 hours."
      action={
        editable && (
          <PendingButton
            variant="primary"
            className="rounded-lg"
            pending={false}
            icon={<PlusIcon />}
            isDisabled={off || !available}
            onPress={() => show("new")}
          >
            New template
          </PendingButton>
        )
      }
    >
      <Notices notice={saved} error={(query.error ?? choose.error)?.message} />
      <MissingKeys capability="templates" names={missing} />
      {!editable && (
        <p className="text-sm text-soft">
          Only the owner can create and edit templates: every user writes from
          the same WhatsApp number.
        </p>
      )}
      {open && (
        <TemplateDialog
          template={open === "new" ? undefined : open}
          onSaved={(message) => {
            setOpen(null);
            setSaved(message);
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {overview ? (
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <Panel
            title="In use"
            description="Which template each message uses. Only approved ones whose body has one parameter, the business name, can be chosen."
          >
            <TemplateChoices
              // The line above says why the list could not be read.
              overview={off ? { ...overview, error: null } : overview}
              disabled={off || choose.isPending}
              saving={choose.isPending ? choose.variables.purpose : null}
              onChoose={(purpose, template) =>
                choose.mutate({ purpose, template })
              }
            />
          </Panel>
          {available && (
            <Panel
              title="On the account"
              description={
                editable
                  ? "Meta lets you edit approved, rejected and paused templates."
                  : "Every template of the shared account."
              }
            >
              <TemplateList
                templates={available}
                inUse={inUse}
                onEdit={editable ? show : undefined}
              />
            </Panel>
          )}
        </div>
      ) : (
        !query.error && <ListSkeleton label="Loading templates" rows={4} />
      )}
    </SettingsPage>
  );
}

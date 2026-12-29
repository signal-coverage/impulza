"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PlusIcon } from "@/src/ui/icons";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { Panel } from "@/src/ui/Panel";
import { SettingsPage } from "@/src/ui/settings/SettingsPage";
import { TemplateChoices } from "@/src/ui/settings/TemplateChoices";
import { TemplateForm } from "@/src/ui/settings/TemplateForm";
import {
  templateKey,
  TemplateList,
  type AccountTemplate,
} from "@/src/ui/settings/TemplateList";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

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
  const form = (template?: AccountTemplate) => (
    <TemplateForm
      key={template ? templateKey(template) : "new"}
      template={template}
      onSaved={(message) => {
        setOpen(null);
        setSaved(message);
      }}
      onCancel={() => setOpen(null)}
    />
  );
  const available = overview?.available;

  return (
    <SettingsPage
      title="Templates"
      description="The WhatsApp messages Meta approves for reaching a business that has not written in the last 24 hours."
      action={
        <PendingButton
          variant="primary"
          className="rounded-lg"
          pending={false}
          icon={<PlusIcon />}
          isDisabled={!available || open === "new"}
          onPress={() => show("new")}
        >
          New template
        </PendingButton>
      }
    >
      <Notices notice={saved} error={(query.error ?? choose.error)?.message} />
      {open === "new" && form()}
      {overview ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Panel
            title="In use"
            description="Which template each message uses. Only approved ones whose body has one parameter, the business name, can be chosen."
          >
            <TemplateChoices
              overview={overview}
              disabled={choose.isPending}
              saving={choose.isPending ? choose.variables.purpose : null}
              onChoose={(purpose, template) =>
                choose.mutate({ purpose, template })
              }
            />
          </Panel>
          {available && (
            <Panel
              title="On the account"
              description="Meta lets you edit approved, rejected and paused templates."
            >
              <TemplateList
                templates={available}
                onEdit={show}
                editor={
                  open && open !== "new"
                    ? { key: templateKey(open), node: form(open) }
                    : undefined
                }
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

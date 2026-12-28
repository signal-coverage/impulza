"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Notices } from "@/src/ui/Notices";
import { Panel } from "@/src/ui/Panel";
import { TemplateChoices } from "@/src/ui/settings/TemplateChoices";
import { useTRPC } from "@/src/ui/trpc";

export function TemplatesSection() {
  const trpc = useTRPC();
  const overview = useQuery(trpc.templates.get.queryOptions());
  const choose = useMutation(trpc.templates.choose.mutationOptions());

  return (
    <Panel
      title="Message templates"
      description="The approved WhatsApp template each message uses. Only those whose body has one parameter, the business name, can be chosen."
    >
      <Notices error={(overview.error ?? choose.error)?.message} />
      {overview.data ? (
        <TemplateChoices
          overview={overview.data}
          disabled={choose.isPending}
          onChoose={(purpose, template) =>
            choose.mutate({ purpose, template })
          }
        />
      ) : (
        !overview.error && <p className="text-sm text-soft">Loading...</p>
      )}
    </Panel>
  );
}

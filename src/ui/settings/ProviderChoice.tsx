"use client";

import { useMutation } from "@tanstack/react-query";
import {
  AI_PROVIDER_INFO,
  AI_PROVIDERS,
  aiProviderOf,
  type AiProvider,
} from "@/src/domain/aiProvider";
import { Notices } from "@/src/ui/Notices";
import { SelectField } from "@/src/ui/SelectField";
import { useTRPC } from "@/src/ui/trpc";

/** Which AI writes Zoe's replies. Changing it is saved at once. */
export function ProviderChoice({ provider }: { provider: AiProvider }) {
  const trpc = useTRPC();
  const update = useMutation(trpc.settings.update.mutationOptions());

  return (
    <div className="grid gap-2">
      <SelectField
        label="AI provider"
        saving={update.isPending}
        value={
          (update.isPending ? update.variables.aiProvider : null) ?? provider
        }
        options={AI_PROVIDERS.map((id) => [id, AI_PROVIDER_INFO[id].label])}
        isDisabled={update.isPending}
        onChange={(next) => update.mutate({ aiProvider: aiProviderOf(next) })}
      />
      <Notices error={update.error?.message} />
    </div>
  );
}

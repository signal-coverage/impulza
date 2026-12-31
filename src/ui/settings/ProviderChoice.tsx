"use client";

import { Spinner } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import {
  AI_PROVIDER_INFO,
  AI_PROVIDERS,
  aiProviderOf,
  type AiProvider,
} from "@/src/domain/aiProvider";
import { Notices } from "@/src/ui/Notices";
import { useTRPC } from "@/src/ui/trpc";

/** Which AI writes Zoe's replies. Changing it is saved at once. */
export function ProviderChoice({ provider }: { provider: AiProvider }) {
  const trpc = useTRPC();
  const update = useMutation(trpc.settings.update.mutationOptions());

  return (
    <div className="grid gap-2">
      <label className="grid gap-1 text-xs text-soft">
        <span className="flex items-center gap-2">
          AI provider
          {update.isPending && (
            <Spinner size="sm" color="current" className="size-3" />
          )}
        </span>
        <select
          value={
            (update.isPending ? update.variables.aiProvider : null) ?? provider
          }
          disabled={update.isPending}
          onChange={(event) =>
            update.mutate({ aiProvider: aiProviderOf(event.target.value) })
          }
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
        >
          {AI_PROVIDERS.map((id) => (
            <option key={id} value={id}>
              {AI_PROVIDER_INFO[id].label}
            </option>
          ))}
        </select>
      </label>
      <Notices error={update.error?.message} />
    </div>
  );
}

"use client";

import { useMutation } from "@tanstack/react-query";
import { useTRPC } from "@/src/ui/trpc";

/** "Find businesses": searches the next target and says what came back. */
export function useFindBusinesses() {
  const trpc = useTRPC();
  const find = useMutation(trpc.run.findNow.mutationOptions());

  const found = find.data;
  const notice = found
    ? `Found ${found.found} new ${found.category} businesses in ${found.zone}.` +
      (found.auditFailures
        ? ` ${found.auditFailures} website audits failed.`
        : "")
    : null;

  return {
    find: () => find.mutate({}),
    finding: find.isPending,
    notice,
    error: find.error,
  };
}

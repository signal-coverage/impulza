"use client";

import { useQuery } from "@tanstack/react-query";
import type { Capability } from "@/src/domain/capability";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

/**
 * The keys each part of the app still lacks. Until that is known nothing is
 * off: the server refuses what cannot work either way.
 */
export function useMissing() {
  const trpc = useTRPC();
  const query = useQuery(trpc.settings.get.queryOptions());
  const missing = useAfterHydration(query.data)?.missing;
  return (capability: Capability): string[] => missing?.[capability] ?? [];
}

"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ListRequest } from "@/src/application/businessViews";
import { NO_FILTERS, type Filters, type Sort } from "@/src/domain/pipeline";
import { missingNames } from "@/src/ui/pipeline/view";
import { useTRPC } from "@/src/ui/trpc";

/** Data, search state and actions shared by the board and the list. */
export function useBusinessData({
  pages,
  withAddress,
}: Pick<ListRequest, "pages" | "withAddress">) {
  const trpc = useTRPC();
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>("newest");

  const list = useQuery(
    trpc.pipeline.list.queryOptions(
      { filters, sort, pages, withAddress },
      // The cards stay on screen while the next ones load.
      { placeholderData: keepPreviousData },
    ),
  );
  const find = useMutation(trpc.run.findNow.mutationOptions());
  const setHandoff = useMutation(trpc.business.setHandoff.mutationOptions());
  const markLost = useMutation(trpc.business.markLost.mutationOptions());

  const found = find.data;
  const notice = found
    ? `Found ${found.found} new ${found.category} businesses in ${found.zone}.` +
      (found.auditFailures
        ? ` ${found.auditFailures} website audits failed.`
        : "")
    : null;

  return {
    list,
    filters,
    setFilters,
    sort,
    setSort,
    options: {
      categories: list.data?.categories ?? [],
      zones: list.data?.zones ?? [],
    },
    find: () => find.mutate({}),
    finding: find.isPending,
    notice,
    nameNotice: missingNames(list.data?.unnamed ?? 0, {
      query: filters.query,
      sort,
    }),
    error:
      (list.error ?? find.error ?? setHandoff.error ?? markLost.error)
        ?.message ?? null,
    takeOver: (id: string, handoff: boolean) =>
      setHandoff.mutate({ id, handoff }),
    markLost: (id: string) => markLost.mutate({ id }),
  };
}

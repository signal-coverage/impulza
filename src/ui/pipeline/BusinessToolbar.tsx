"use client";

import { Button, Skeleton, Toolbar } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { NO_FILTERS, type Filters } from "@/src/domain/pipeline";
import { FilterSelect } from "@/src/ui/pipeline/FilterSelect";
import { FindButton } from "@/src/ui/pipeline/PageActions";
import type { FilterOptions } from "@/src/ui/pipeline/TopBar";
import { asOptions, filterChoices, OFFERS } from "@/src/ui/pipeline/view";
import { useTRPC } from "@/src/ui/trpc";

/** The filters of the list of businesses, on a tinted bar unlike the list. */
export function BusinessToolbar({
  options,
  loading,
  filters,
  onFilters,
  onFind,
  finding,
}: {
  /** What the businesses have. */
  options: FilterOptions;
  /** The businesses are not here yet, so neither is what they have. */
  loading: boolean;
  filters: Filters;
  onFilters: (filters: Filters) => void;
  onFind: () => void;
  finding: boolean;
}) {
  const trpc = useTRPC();
  const targets = useQuery(trpc.targets.list.queryOptions());
  const queued = targets.data ?? [];
  const filtered = Boolean(filters.category || filters.zone || filters.offer);

  return (
    <Toolbar
      aria-label="Filters"
      aria-busy={loading || undefined}
      className="grid w-full min-w-0 grid-flow-row grid-cols-2 items-end gap-2 rounded-xl bg-paper p-3 sm:grid-cols-[repeat(3,minmax(0,12rem))_auto_1fr] sm:gap-3"
    >
      {loading ? (
        <>
          <p role="status" className="sr-only">
            Loading the filters
          </p>
          {[0, 1, 2].map((filter) => (
            <Skeleton key={filter} className="h-12 rounded-lg" />
          ))}
        </>
      ) : (
        <>
          <FilterSelect
            label="Category"
            value={filters.category}
            options={asOptions(
              filterChoices(
                options.categories,
                queued.map((target) => target.category),
                filters.category,
              ),
            )}
            onChange={(category) => onFilters({ ...filters, category })}
          />
          <FilterSelect
            label="Zone"
            value={filters.zone}
            options={asOptions(
              filterChoices(
                options.zones,
                queued.map((target) => target.zone),
                filters.zone,
              ),
            )}
            onChange={(zone) => onFilters({ ...filters, zone })}
          />
          <FilterSelect
            label="Offer"
            value={filters.offer}
            options={OFFERS}
            onChange={(offer) =>
              onFilters({ ...filters, offer: offer as Filters["offer"] })
            }
          />
          <Button
            variant="outline"
            size="sm"
            className="rounded-lg bg-white"
            isDisabled={!filtered}
            onPress={() => onFilters({ ...NO_FILTERS, query: filters.query })}
          >
            Clear filters
          </Button>
        </>
      )}
      <div className="col-span-full flex flex-wrap items-center justify-end gap-2 sm:col-span-1 sm:col-start-5">
        <FindButton onFind={onFind} finding={finding} />
      </div>
    </Toolbar>
  );
}

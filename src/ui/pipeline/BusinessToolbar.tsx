"use client";

import { Button, Skeleton } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { NO_FILTERS, type Filters } from "@/src/domain/pipeline";
import { FilterSelect } from "@/src/ui/pipeline/FilterSelect";
import { SearchQueue } from "@/src/ui/pipeline/SearchQueue";
import type { FilterOptions } from "@/src/ui/pipeline/TopBar";
import { asOptions, filterChoices, OFFERS } from "@/src/ui/pipeline/view";
import { useTRPC } from "@/src/ui/trpc";

const row =
  "grid grid-cols-2 items-end gap-2 border-t border-line pt-3 sm:grid-cols-[repeat(3,minmax(0,12rem))_auto] sm:justify-start sm:gap-3";

/** The search queue and the filters of the list of businesses. */
export function BusinessToolbar({
  options,
  loading,
  filters,
  onFilters,
}: {
  /** What the businesses have. */
  options: FilterOptions;
  /** The businesses are not here yet, so neither is what they have. */
  loading: boolean;
  filters: Filters;
  onFilters: (filters: Filters) => void;
}) {
  const trpc = useTRPC();
  const targets = useQuery(trpc.targets.list.queryOptions());
  const queued = targets.data ?? [];
  const filtered = Boolean(filters.category || filters.zone || filters.offer);

  return (
    // min-w-0: the queue scrolls inside instead of widening the page.
    <section
      aria-label="Search queue and filters"
      className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-line p-3"
    >
      <SearchQueue
        targets={targets.data}
        error={targets.error?.message}
        filters={filters}
        onFilters={onFilters}
      />
      {loading ? (
        <div aria-busy="true" className={row}>
          <p role="status" className="sr-only">
            Loading the filters
          </p>
          {[0, 1, 2].map((filter) => (
            <Skeleton key={filter} className="h-12 rounded-lg" />
          ))}
        </div>
      ) : (
        <div role="group" aria-label="Filters" className={row}>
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
            className="rounded-lg"
            isDisabled={!filtered}
            onPress={() => onFilters({ ...NO_FILTERS, query: filters.query })}
          >
            Clear filters
          </Button>
        </div>
      )}
    </section>
  );
}

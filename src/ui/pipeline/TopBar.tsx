"use client";

import { Button, Dropdown, Popover, SearchField, Spinner } from "@heroui/react";
import { FilterIcon, SortIcon } from "@/src/ui/icons";
import { NO_FILTERS, type Filters, type Sort } from "@/src/domain/pipeline";
import { FilterSelect } from "@/src/ui/pipeline/FilterSelect";
import { PageActions } from "@/src/ui/pipeline/PageActions";
import { asOptions, OFFERS, SORTS } from "@/src/ui/pipeline/view";

/** What the filters can choose from. */
export interface FilterOptions {
  categories: string[];
  zones: string[];
}

const trigger = "gap-2 bg-transparent px-3 text-sm font-medium";

function FilterMenu({
  options,
  filters,
  onChange,
}: {
  options: FilterOptions;
  filters: Filters;
  onChange: (filters: Filters) => void;
}) {
  const active = [filters.offer, filters.category, filters.zone].filter(
    Boolean,
  ).length;

  return (
    <Popover>
      <Button variant="ghost" className={trigger}>
        <FilterIcon />
        Filters{active > 0 && ` (${active})`}
      </Button>
      <Popover.Content placement="bottom end">
        <Popover.Dialog aria-label="Filters" className="grid w-56 gap-3 p-3">
          <FilterSelect
            label="Offer"
            value={filters.offer}
            options={OFFERS}
            onChange={(offer) =>
              onChange({ ...filters, offer: offer as Filters["offer"] })
            }
          />
          <FilterSelect
            label="Category"
            value={filters.category}
            options={asOptions(options.categories)}
            onChange={(category) => onChange({ ...filters, category })}
          />
          <FilterSelect
            label="Zone"
            value={filters.zone}
            options={asOptions(options.zones)}
            onChange={(zone) => onChange({ ...filters, zone })}
          />
          <Button
            variant="outline"
            size="sm"
            isDisabled={active === 0}
            onPress={() => onChange({ ...NO_FILTERS, query: filters.query })}
          >
            Clear filters
          </Button>
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

export function TopBar({
  options,
  filters,
  onFilters,
  sort,
  onSort,
  onFind,
  finding,
  updating,
}: {
  /** Of the filters menu. Absent where the page has its filters elsewhere. */
  options?: FilterOptions;
  filters: Filters;
  onFilters: (filters: Filters) => void;
  sort: Sort;
  onSort: (sort: Sort) => void;
  onFind: () => void;
  finding: boolean;
  /** The list on screen is about to change. */
  updating: boolean;
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-1 gap-y-3">
      <div className="mr-auto flex min-w-52 flex-1 items-center gap-2.5 text-soft">
        <SearchField
          aria-label="Search by business name"
          value={filters.query}
          onChange={(query) => onFilters({ ...filters, query })}
          className="w-full max-w-80"
        >
          {/* A grey ring: the theme's focus colour reads as a black border. */}
          <SearchField.Group className="w-full bg-transparent shadow-none [--focus:#8f8f8a] data-[focus-within=true]:ring-1">
            <SearchField.SearchIcon />
            <SearchField.Input
              placeholder="Search business..."
              className="w-full min-w-0 text-ink placeholder:text-soft"
            />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        {updating && (
          <span role="status" className="flex items-center">
            <Spinner size="sm" color="current" />
            <span className="sr-only">Updating the list</span>
          </span>
        )}
      </div>

      <Dropdown>
        <Button variant="ghost" className={trigger}>
          <SortIcon />
          Sort by
        </Button>
        <Dropdown.Popover placement="bottom end">
          <Dropdown.Menu
            aria-label="Sort by"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[sort]}
            onSelectionChange={(keys) => {
              const [next] = keys as Set<Sort>;
              if (next) onSort(next);
            }}
          >
            {Object.entries(SORTS).map(([id, label]) => (
              <Dropdown.Item key={id} id={id} textValue={label}>
                <Dropdown.ItemIndicator />
                {label}
              </Dropdown.Item>
            ))}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
      {options && (
        <FilterMenu options={options} filters={filters} onChange={onFilters} />
      )}
      <PageActions onFind={onFind} finding={finding} />
    </header>
  );
}

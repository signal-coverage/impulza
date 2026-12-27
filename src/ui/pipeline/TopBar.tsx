"use client";

import { useClerk } from "@clerk/nextjs";
import { Button, Dropdown, Popover } from "@heroui/react";
import { useRouter } from "next/navigation";
import {
  FilterIcon,
  PlusIcon,
  SearchIcon,
  SortIcon,
  UserIcon,
} from "@/src/ui/icons";
import { NO_FILTERS, type Filters, type Sort } from "@/src/domain/pipeline";
import { SORTS } from "@/src/ui/pipeline/view";

/** What the filters can choose from. */
export interface FilterOptions {
  categories: string[];
  zones: string[];
}

const trigger = "gap-2 bg-transparent px-3 text-sm font-medium";

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1 text-xs text-soft">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm text-ink"
      >
        <option value="">All</option>
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

const asOptions = (values: string[]) =>
  values.map((value): [string, string] => [value, value]);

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
            options={[
              ["LANDING", "Landing page"],
              ["REDESIGN", "Redesign"],
            ]}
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
            onPress={() =>
              onChange({ ...NO_FILTERS, query: filters.query })
            }
          >
            Clear filters
          </Button>
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

function OwnerDropdown({ onSignOut }: { onSignOut?: () => void }) {
  const router = useRouter();
  return (
    <Dropdown>
      <Button variant="ghost" className={trigger}>
        <UserIcon />
        Me
      </Button>
      <Dropdown.Popover placement="bottom end">
        <Dropdown.Menu aria-label="Owner">
          <Dropdown.Item
            id="settings"
            textValue="Settings"
            onAction={() => router.push("/settings")}
          >
            Settings
          </Dropdown.Item>
          {onSignOut ? (
            <Dropdown.Item
              id="sign-out"
              textValue="Sign out"
              onAction={onSignOut}
            >
              Sign out
            </Dropdown.Item>
          ) : null}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

function SignedInOwnerMenu() {
  const { signOut } = useClerk();
  return (
    <OwnerDropdown
      onSignOut={() => void signOut({ redirectUrl: "/sign-in" })}
    />
  );
}

// Inlined at build time; useClerk only works under ClerkProvider.
const OwnerMenu = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  ? SignedInOwnerMenu
  : OwnerDropdown;

export function TopBar({
  options,
  filters,
  onFilters,
  sort,
  onSort,
  onFind,
  finding,
}: {
  options: FilterOptions;
  filters: Filters;
  onFilters: (filters: Filters) => void;
  sort: Sort;
  onSort: (sort: Sort) => void;
  onFind: () => void;
  finding: boolean;
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-1 gap-y-3">
      <label className="mr-auto flex min-w-52 flex-1 items-center gap-2.5 text-soft">
        <SearchIcon />
        <input
          type="search"
          aria-label="Search by business name"
          placeholder="Search business..."
          value={filters.query}
          onChange={(event) =>
            onFilters({ ...filters, query: event.target.value })
          }
          className="w-full max-w-72 bg-transparent py-1.5 text-sm text-ink placeholder:text-soft"
        />
      </label>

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
      <FilterMenu options={options} filters={filters} onChange={onFilters} />
      <OwnerMenu />

      <Button
        variant="primary"
        className="ml-2 gap-2 rounded-lg"
        isDisabled={finding}
        onPress={onFind}
      >
        <PlusIcon />
        {finding ? "Searching..." : "Find businesses"}
      </Button>
    </header>
  );
}

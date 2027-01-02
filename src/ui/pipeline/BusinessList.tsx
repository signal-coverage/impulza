"use client";

import { Checkbox } from "@heroui/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { PAGE_SIZE, type Show } from "@/src/domain/pipeline";
import type { BusinessState } from "@/src/domain/types";
import { formatShortDate, reversalLabel, stateLabel } from "@/src/ui/format";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { withSelected } from "@/src/ui/pipeline/bulk";
import { BulkActions, type BulkReport } from "@/src/ui/pipeline/BulkActions";
import { BusinessToolbar } from "@/src/ui/pipeline/BusinessToolbar";
import { summaryOf, type Card } from "@/src/ui/pipeline/BusinessCard";
import { CardMenu, type CardActions } from "@/src/ui/pipeline/CardMenu";
import { SearchQueue } from "@/src/ui/pipeline/SearchQueue";
import { ShowMore } from "@/src/ui/pipeline/ShowMore";
import { TopBar } from "@/src/ui/pipeline/TopBar";
import { useBusinessData } from "@/src/ui/pipeline/useBusinessData";
import { useTRPC } from "@/src/ui/trpc";

const STATES: BusinessState[] = [
  "NEW",
  "CONTACTED",
  "REPLIED",
  "PREVIEW_SENT",
  "PAID",
  "DELIVERED",
  "LOST",
  "UNREACHABLE",
  "OPTED_OUT",
];

const TABS: Array<[Show, string]> = [
  ["all", "All"],
  ["waiting", "Waiting for you"],
  ["paid", "Deal closed"],
  ...STATES.map((state): [Show, string] => [state, stateLabel(state)]),
];

function Row({
  card,
  selected,
  disabled,
  onSelect,
  actions,
}: {
  card: Card;
  selected: boolean;
  disabled: boolean;
  onSelect: (on: boolean) => void;
  actions: CardActions;
}) {
  return (
    <li
      // The link of the name covers the row; the controls sit above it.
      className={`relative isolate flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-paper ${selected ? "bg-paper" : ""}`}
    >
      <Checkbox
        className="relative z-10"
        aria-label={`Select ${card.name}`}
        isSelected={selected}
        isDisabled={disabled}
        onChange={onSelect}
      >
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
        </Checkbox.Content>
      </Checkbox>
      <div className="min-w-48 flex-1">
        <Link
          href={`/businesses/${card.id}`}
          className="text-sm font-medium outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-[#8f8f8a] focus-visible:after:ring-inset"
        >
          {card.name}
        </Link>
        <p className="line-clamp-1 text-xs text-soft">{summaryOf(card)}</p>
      </div>
      {card.handoff && (
        <span className="rounded-md bg-ink px-2 py-0.5 text-xs text-white">
          Waiting for you
        </span>
      )}
      {card.reversal && (
        <span className="rounded-md border border-ink px-2 py-0.5 text-xs font-medium">
          {reversalLabel(card.reversal)}
        </span>
      )}
      <span className="w-28 text-xs">{stateLabel(card.state)}</span>
      <span className="w-24 text-xs text-soft">
        {card.contactedAt ? formatShortDate(card.contactedAt) : "—"}
      </span>
      <div className="relative z-10">
        <CardMenu business={card} actions={actions} />
      </div>
    </li>
  );
}

export function BusinessList({ show }: { show?: string }) {
  const trpc = useTRPC();
  const selected = TABS.find(([id]) => id === show)?.[0] ?? "all";
  const [more, setMore] = useState({ show: selected, limit: PAGE_SIZE });
  // Each tab starts again from its first page.
  const limit = more.show === selected ? more.limit : PAGE_SIZE;
  const data = useBusinessData({
    pages: [{ show: selected, limit }],
    withAddress: false,
  });
  // While another tab loads, the one left behind is still the data at hand.
  const loaded = data.list.data?.pages[0];
  const page = loaded?.show === selected ? loaded : undefined;
  const rows = page?.cards ?? [];

  const matching = useQuery(
    trpc.pipeline.matching.queryOptions(
      { show: selected, filters: data.filters },
      { placeholderData: keepPreviousData },
    ),
  );
  // A selection belongs to what was on screen when it was made: with another
  // tab, search or filter it starts empty, so nothing hidden is acted on.
  const scope = JSON.stringify([selected, data.filters]);
  const [selection, setSelection] = useState({
    scope,
    ids: new Set<string>(),
  });
  const ids = selection.scope === scope ? selection.ids : new Set<string>();
  const select = (next: Set<string>) => setSelection({ scope, ids: next });
  const [report, setReport] = useState<{
    scope: string;
    value: BulkReport;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const shownReport = report?.scope === scope ? report.value : null;

  return (
    <div className="grid gap-5 px-5 py-5 md:px-8">
      <TopBar
        filters={data.filters}
        onFilters={data.setFilters}
        sort={data.sort}
        onSort={data.setSort}
        onFind={data.find}
        finding={data.finding}
        updating={data.updating}
      />
      <Notices notice={data.notice} error={data.error} />
      <Notices notice={data.nameNotice} />
      <h1 className="text-2xl font-medium tracking-tight">Businesses</h1>

      <BusinessToolbar
        options={data.options}
        loading={data.list.isPending}
        filters={data.filters}
        onFilters={data.setFilters}
      />

      <SearchQueue filters={data.filters} onFilters={data.setFilters} />

      <nav aria-label="State" className="flex flex-wrap gap-2">
        {TABS.map(([id, label]) => (
          <Link
            key={id}
            href={id === "all" ? "/businesses" : `/businesses?show=${id}`}
            aria-current={id === selected ? "page" : undefined}
            className="rounded-lg border border-line px-3 py-1.5 text-xs transition-colors hover:border-ink aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-white"
          >
            {label} {data.list.data?.counts[id]}
          </Link>
        ))}
      </nav>

      <Notices
        notice={shownReport?.notice}
        error={shownReport?.error ?? matching.error?.message}
      />

      {!page && !data.list.isError ? (
        <ListSkeleton label="Loading businesses" />
      ) : (
        <div
          className={`rounded-xl border border-line transition-opacity ${data.updating ? "opacity-60" : ""}`}
        >
          <div className="sticky top-0 z-10 rounded-t-xl border-b border-line bg-white">
            <BulkActions
              matching={matching.data ?? []}
              ready={matching.data !== undefined && !matching.isPlaceholderData}
              shown={rows.length}
              selected={ids}
              onSelected={select}
              onReport={(value) => setReport(value && { scope, value })}
              onBusy={setBusy}
            />
          </div>
          <ul aria-label="Businesses" className="divide-y divide-line">
            {rows.map((card) => (
              <Row
                key={card.id}
                card={card}
                selected={ids.has(card.id)}
                disabled={busy}
                onSelect={(on) => select(withSelected(ids, card.id, on))}
                actions={{
                  takeOver: data.takeOver,
                  markLost: data.markLost,
                  actingOn: data.actingOn,
                }}
              />
            ))}
            {rows.length === 0 && (
              <li className="px-4 py-6 text-sm text-soft">
                No businesses match.
              </li>
            )}
          </ul>
        </div>
      )}
      {page && rows.length < page.total && (
        <ShowMore
          list="Businesses"
          isDisabled={data.list.isPlaceholderData}
          pending={data.list.isPlaceholderData && limit > rows.length}
          onPress={() => setMore({ show: selected, limit: limit + PAGE_SIZE })}
        />
      )}
    </div>
  );
}

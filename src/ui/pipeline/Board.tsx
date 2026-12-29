"use client";

import { Skeleton } from "@heroui/react";
import { SwapIcon } from "@/src/ui/icons";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { BusinessCard, type Card } from "@/src/ui/pipeline/BusinessCard";
import type { CardActions } from "@/src/ui/pipeline/CardMenu";
import { ShowMore } from "@/src/ui/pipeline/ShowMore";
import { COLUMNS, type Column } from "@/src/ui/pipeline/view";

export interface ColumnView {
  limit: number;
  reversed: boolean;
}

export interface ColumnControl {
  column: number;
  control: "reverse" | "more";
}

/** Cards on their way. */
function CardSkeletons() {
  return (
    <div aria-busy="true" className="grid gap-3">
      <p role="status" className="sr-only">
        Loading businesses
      </p>
      {[0, 1, 2].map((card) => (
        <div
          key={card}
          className="grid gap-3 rounded-xl border border-line bg-white p-4"
        >
          <Skeleton className="h-3.5 w-2/3 rounded-full" />
          <Skeleton className="h-2.5 rounded-full" />
          <Skeleton className="h-2.5 w-4/5 rounded-full" />
          <Skeleton className="mt-1 h-6 w-24 rounded-md" />
        </div>
      ))}
    </div>
  );
}

function BoardColumn({
  column,
  view,
  page,
  loading,
  fetching,
  asked,
  actions,
  onReverse,
  onMore,
}: {
  column: Column;
  view: ColumnView;
  page?: { total: number; cards: Card[] };
  loading: boolean;
  /** The next cards are on their way. */
  fetching: boolean;
  /** Which of this column's buttons asked for what is loading. */
  asked: ColumnControl["control"] | null;
  actions: CardActions;
  onReverse: () => void;
  onMore: () => void;
}) {
  const cards = page?.cards ?? [];
  const total = page?.total ?? 0;

  return (
    <section
      aria-label={column.title}
      className="flex min-w-64 flex-1 flex-col gap-3"
    >
      <header className="flex items-center justify-between gap-2 py-1">
        <h2 className="text-lg font-medium tracking-tight">{column.title}</h2>
        <PendingButton
          variant="outline"
          size="sm"
          // The icon follows the number.
          className="flex-row-reverse rounded-lg"
          aria-label={`${total} businesses. Reverse order of ${column.title}`}
          aria-pressed={view.reversed}
          pending={asked === "reverse"}
          icon={<SwapIcon className="size-3.5" />}
          onPress={onReverse}
        >
          {total}
        </PendingButton>
      </header>
      {cards.map((card) => (
        <BusinessCard
          key={card.id}
          card={card}
          closed={column.closed}
          actions={actions}
        />
      ))}
      {cards.length === 0 &&
        (loading ? (
          <CardSkeletons />
        ) : (
          <p className="rounded-xl border border-dashed border-line p-4 text-xs text-soft">
            No businesses here yet.
          </p>
        ))}
      {cards.length < total && (
        <ShowMore
          list={column.title}
          isDisabled={fetching}
          pending={asked === "more"}
          onPress={onMore}
        />
      )}
    </section>
  );
}

export function Board({
  views,
  pages,
  loading,
  fetching,
  asked = null,
  actions,
  onReverse,
  onMore,
}: {
  /** One per column, as are the pages. */
  views: ColumnView[];
  pages?: Array<{ total: number; cards: Card[] }>;
  loading: boolean;
  fetching: boolean;
  asked?: ColumnControl | null;
  actions: CardActions;
  onReverse: (column: number) => void;
  onMore: (column: number) => void;
}) {
  return (
    // relative: keeps the absolute screen-reader labels inside the scroller.
    <div className="relative flex gap-5 overflow-x-auto px-5 py-5 md:px-8">
      {COLUMNS.map((column, index) => (
        <BoardColumn
          key={column.title}
          column={column}
          view={views[index]}
          page={pages?.[index]}
          loading={loading}
          fetching={fetching}
          asked={asked?.column === index ? asked.control : null}
          actions={actions}
          onReverse={() => onReverse(index)}
          onMore={() => onMore(index)}
        />
      ))}
    </div>
  );
}

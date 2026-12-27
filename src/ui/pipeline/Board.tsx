"use client";

import { Button } from "@heroui/react";
import { SwapIcon } from "@/src/ui/icons";
import { BusinessCard, type Card } from "@/src/ui/pipeline/BusinessCard";
import type { CardActions } from "@/src/ui/pipeline/CardMenu";
import { ShowMore } from "@/src/ui/pipeline/ShowMore";
import { COLUMNS, type Column } from "@/src/ui/pipeline/view";

export interface ColumnView {
  limit: number;
  reversed: boolean;
}

function BoardColumn({
  column,
  view,
  page,
  loading,
  fetching,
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
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 rounded-lg"
          aria-label={`${total} businesses. Reverse order of ${column.title}`}
          aria-pressed={view.reversed}
          onPress={onReverse}
        >
          {total}
          <SwapIcon className="size-3.5" />
        </Button>
      </header>
      {cards.map((card) => (
        <BusinessCard
          key={card.id}
          card={card}
          closed={column.closed}
          actions={actions}
        />
      ))}
      {cards.length === 0 && (
        <p className="rounded-xl border border-dashed border-line p-4 text-xs text-soft">
          {loading ? "Loading..." : "No businesses here yet."}
        </p>
      )}
      {cards.length < total && (
        <ShowMore list={column.title} isDisabled={fetching} onPress={onMore} />
      )}
    </section>
  );
}

export function Board({
  views,
  pages,
  loading,
  fetching,
  actions,
  onReverse,
  onMore,
}: {
  /** One per column, as are the pages. */
  views: ColumnView[];
  pages?: Array<{ total: number; cards: Card[] }>;
  loading: boolean;
  fetching: boolean;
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
          actions={actions}
          onReverse={() => onReverse(index)}
          onMore={() => onMore(index)}
        />
      ))}
    </div>
  );
}

"use client";

import { useState } from "react";
import { PAGE_SIZE } from "@/src/domain/pipeline";
import { Notices } from "@/src/ui/Notices";
import {
  Board,
  type ColumnControl,
  type ColumnView,
} from "@/src/ui/pipeline/Board";
import { TopBar } from "@/src/ui/pipeline/TopBar";
import { useBusinessData } from "@/src/ui/pipeline/useBusinessData";
import { COLUMNS } from "@/src/ui/pipeline/view";

export function BoardView() {
  const [views, setViews] = useState<ColumnView[]>(() =>
    COLUMNS.map(() => ({ limit: PAGE_SIZE, reversed: false })),
  );
  // The button that asked for what is loading shows it.
  const [asked, setAsked] = useState<ColumnControl | null>(null);
  const change = (column: number, next: (view: ColumnView) => ColumnView) =>
    setViews((all) => all.map((v, i) => (i === column ? next(v) : v)));
  const data = useBusinessData({
    pages: COLUMNS.map(({ show }, i) => ({ show, ...views[i] })),
    // The cards show the address.
    withAddress: true,
  });

  return (
    <>
      <div className="grid gap-4 bg-paper px-5 py-5 md:px-8">
        <h1 className="text-2xl font-medium tracking-tight">Board</h1>
        <TopBar
          options={data.options}
          filters={data.filters}
          onFilters={(filters) => {
            setAsked(null);
            data.setFilters(filters);
          }}
          sort={data.sort}
          onSort={(sort) => {
            setAsked(null);
            data.setSort(sort);
          }}
          onFind={data.find}
          finding={data.finding}
          updating={data.updating}
        />
        <Notices notice={data.notice} error={data.error} />
        <Notices notice={data.nameNotice} />
      </div>
      <Board
        views={views}
        pages={data.list.data?.pages}
        loading={data.list.isPending}
        fetching={data.updating}
        asked={data.updating ? asked : null}
        actions={{
          takeOver: data.takeOver,
          markLost: data.markLost,
          actingOn: data.actingOn,
        }}
        onReverse={(column) => {
          setAsked({ column, control: "reverse" });
          change(column, (v) => ({ ...v, reversed: !v.reversed }));
        }}
        onMore={(column) => {
          setAsked({ column, control: "more" });
          change(column, (v) => ({ ...v, limit: v.limit + PAGE_SIZE }));
        }}
      />
    </>
  );
}

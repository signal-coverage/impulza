"use client";

import { useState } from "react";
import { PAGE_SIZE } from "@/src/domain/pipeline";
import { Notices } from "@/src/ui/Notices";
import { Board, type ColumnView } from "@/src/ui/pipeline/Board";
import { StatBand } from "@/src/ui/pipeline/StatBand";
import { TopBar } from "@/src/ui/pipeline/TopBar";
import { useBusinessData } from "@/src/ui/pipeline/useBusinessData";
import { COLUMNS } from "@/src/ui/pipeline/view";

export function Dashboard() {
  const [views, setViews] = useState<ColumnView[]>(() =>
    COLUMNS.map(() => ({ limit: PAGE_SIZE, reversed: false })),
  );
  const change = (column: number, next: (view: ColumnView) => ColumnView) =>
    setViews((all) => all.map((v, i) => (i === column ? next(v) : v)));
  const data = useBusinessData({
    pages: COLUMNS.map(({ show }, i) => ({ show, ...views[i] })),
    // The cards show the address.
    withAddress: true,
  });

  return (
    <>
      <h1 className="sr-only">Dashboard</h1>
      <div className="grid gap-6 bg-paper px-5 py-5 md:px-8 md:pb-6">
        <TopBar
          options={data.options}
          filters={data.filters}
          onFilters={data.setFilters}
          sort={data.sort}
          onSort={data.setSort}
          onFind={data.find}
          finding={data.finding}
        />
        <Notices notice={data.notice} error={data.error} />
        <Notices notice={data.nameNotice} />
        <StatBand />
      </div>
      <Board
        views={views}
        pages={data.list.data?.pages}
        loading={data.list.isPending}
        fetching={data.list.isPlaceholderData}
        actions={{ takeOver: data.takeOver, markLost: data.markLost }}
        onReverse={(column) =>
          change(column, (v) => ({ ...v, reversed: !v.reversed }))
        }
        onMore={(column) =>
          change(column, (v) => ({ ...v, limit: v.limit + PAGE_SIZE }))
        }
      />
    </>
  );
}

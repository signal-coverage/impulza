"use client";

import { Notices } from "@/src/ui/Notices";
import { PageActions } from "@/src/ui/pipeline/PageActions";
import { StatBand } from "@/src/ui/pipeline/StatBand";
import { useFindBusinesses } from "@/src/ui/pipeline/useFindBusinesses";

/** The figures: what came in, what waits and how far the sales get. */
export function Overview() {
  const search = useFindBusinesses();
  return (
    <div className="grid content-start gap-5 px-5 py-5 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-medium tracking-tight">Overview</h1>
        <PageActions onFind={search.find} finding={search.finding} />
      </header>
      <Notices notice={search.notice} error={search.error?.message} />
      <div className="grid gap-6 rounded-2xl bg-paper p-5 md:p-6">
        <StatBand />
      </div>
    </div>
  );
}

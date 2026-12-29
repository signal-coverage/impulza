"use client";

import { OwnerMenu } from "@/src/ui/pipeline/PageActions";
import { StatBand } from "@/src/ui/pipeline/StatBand";

/** The figures: what came in, what waits and how far the sales get. */
export function Overview() {
  return (
    <div className="grid content-start gap-5 px-5 py-5 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-medium tracking-tight">Overview</h1>
        <OwnerMenu />
      </header>
      <div className="grid gap-6 rounded-2xl bg-paper p-5 md:p-6">
        <StatBand />
      </div>
    </div>
  );
}

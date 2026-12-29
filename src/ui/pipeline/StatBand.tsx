"use client";

import { Skeleton } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { formatArs } from "@/src/ui/format";
import { ArrowRightIcon } from "@/src/ui/icons";
import { Notices } from "@/src/ui/Notices";
import { Gauge } from "@/src/ui/pipeline/Gauge";
import { NewContactsChart } from "@/src/ui/pipeline/NewContactsChart";
import { SalesFunnel } from "@/src/ui/pipeline/SalesFunnel";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

function Figure({
  value,
  label,
  note,
  href,
}: {
  value: string;
  label: string;
  note?: string;
  href: string;
}) {
  return (
    <Link href={href} className="group grid gap-6 rounded-lg p-1">
      <span className="grid gap-1">
        <span className="text-3xl font-medium tracking-tight">{value}</span>
        {note && <span className="text-[11px] text-soft">{note}</span>}
      </span>
      <span className="flex items-end justify-between gap-6 text-xs text-soft">
        {/* Fixed width and height keep the figures aligned with each other. */}
        <span className="h-8 w-20">{label}</span>
        <ArrowRightIcon className="size-4 text-ink transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

/** The figures on their way, at their size so nothing jumps. */
function StatSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-6">
      <p role="status" className="sr-only">
        Loading the summary
      </p>
      <div className="flex min-h-40 flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <Skeleton className="h-32 w-56 rounded-xl" />
        <Skeleton className="h-28 w-56 rounded-t-full" />
        <Skeleton className="h-20 w-28 rounded-xl" />
        <Skeleton className="h-20 w-28 rounded-xl" />
      </div>
      <div className="grid gap-3 md:grid-cols-4 md:gap-4">
        {[0, 1, 2, 3].map((step) => (
          <Skeleton key={step} className="h-16 rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export function StatBand() {
  const trpc = useTRPC();
  const stats = useQuery(trpc.stats.get.queryOptions());
  const data = useAfterHydration(stats.data);

  if (!data) {
    return stats.isError ? (
      <Notices error={stats.error.message} />
    ) : (
      <StatSkeleton />
    );
  }

  return (
    <>
      <section
        aria-label="Summary"
        className="flex min-h-40 flex-wrap items-end justify-between gap-x-10 gap-y-6"
      >
        <NewContactsChart days={data.days} />
        <Gauge rate={data.successRate} label="Successful deals" />
        <Figure
          value={String(data.waiting)}
          label="Waiting for you"
          href="/businesses?show=waiting"
        />
        <Figure
          value={formatArs(data.receivedArs)}
          label="Payments received"
          note={
            data.reversedArs > 0
              ? `Net of ${formatArs(data.reversedArs)} returned`
              : undefined
          }
          href="/businesses?show=paid"
        />
      </section>
      <SalesFunnel funnel={data.funnel} />
    </>
  );
}

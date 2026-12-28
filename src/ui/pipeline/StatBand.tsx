"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { formatArs } from "@/src/ui/format";
import { ArrowRightIcon } from "@/src/ui/icons";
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

export function StatBand() {
  const trpc = useTRPC();
  const stats = useQuery(trpc.stats.get.queryOptions());
  const data = useAfterHydration(stats.data);

  // Reserve the height so the board does not jump when numbers arrive.
  if (!data) return <div className="h-40" aria-busy />;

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

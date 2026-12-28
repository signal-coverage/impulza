import type { Funnel, FunnelStepId } from "@/src/domain/funnel";

const LABELS: Record<FunnelStepId, string> = {
  contacted: "Contacted",
  replied: "Replied",
  previewSent: "Preview sent",
  sold: "Sold",
};

function reversedNote(count: number): string {
  const [sales, are] = count === 1 ? ["sale", "is"] : ["sales", "are"];
  return `${count} ${sales} refunded or charged back ${are} not counted as sold.`;
}

/**
 * All time. Everything is written out; the bars only repeat the counts, so
 * nothing depends on seeing them or telling colors apart.
 */
export function SalesFunnel({ funnel }: { funnel: Funnel }) {
  const { steps, reversed } = funnel;
  const total = steps[0]?.count ?? 0;

  return (
    <section aria-labelledby="funnel-title" className="grid gap-3">
      <h2 id="funnel-title" className="text-sm font-medium">
        Sales funnel
      </h2>
      <ol className="grid gap-3 md:grid-cols-4 md:gap-4">
        {steps.map((step, index) => {
          const before = index > 0 ? LABELS[steps[index - 1].id] : null;
          return (
            <li key={step.id} className="grid content-start gap-1.5">
              <p className="flex items-baseline justify-between gap-3">
                <span className="text-xs text-soft">{LABELS[step.id]}</span>{" "}
                <span className="text-2xl font-medium tracking-tight">
                  {step.count}
                </span>
              </p>
              <div aria-hidden className="h-2 rounded-xs bg-ink/10">
                <div
                  className="h-full rounded-xs bg-ink"
                  style={{
                    width: `${total ? (step.count / total) * 100 : 0}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-soft">
                {before === null
                  ? "All time"
                  : step.fromPrevious === null
                    ? `No ${before.toLowerCase()} yet`
                    : `${Math.round(step.fromPrevious * 100)}% of ${before.toLowerCase()}`}
              </p>
            </li>
          );
        })}
      </ol>
      <p className="text-[11px] text-soft">
        Test messages are left out.
        {reversed > 0 && ` ${reversedNote(reversed)}`}
      </p>
    </section>
  );
}

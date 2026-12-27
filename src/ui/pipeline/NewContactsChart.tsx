import { axisMax, weekdayLabel } from "@/src/ui/format";

type Day = { date: string; contacted: number; replied: number };

const PLOT = "h-24";

/** Grouped bars: hatched is contacted, solid is replied. */
export function NewContactsChart({ days }: { days: Day[] }) {
  const max = axisMax(
    Math.max(0, ...days.flatMap((d) => [d.contacted, d.replied])),
  );
  const height = (value: number) => ({ height: `${(value / max) * 100}%` });

  return (
    <figure className="min-w-56">
      <figcaption className="mb-3 flex items-center justify-between gap-4 text-sm font-medium">
        New contacts
        <span className="flex gap-3 text-[11px] font-normal text-soft">
          <span className="flex items-center gap-1">
            <span className="hatched size-2.5" /> Contacted
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2.5 rounded-xs bg-ink" /> Replied
          </span>
        </span>
      </figcaption>
      <div className="flex gap-2 text-[10px] text-soft" aria-hidden>
        <div className={`${PLOT} flex flex-col justify-between leading-none`}>
          <span>{max}</span>
          <span>{max / 2}</span>
          <span>0</span>
        </div>
        <div className="flex flex-1 justify-between gap-2">
          {days.map((day) => (
            <div
              key={day.date}
              className="flex flex-col items-center gap-1.5"
              title={`${weekdayLabel(day.date)}: ${day.contacted} contacted, ${day.replied} replied`}
            >
              <div className={`${PLOT} flex items-end gap-0.5`}>
                <div
                  className="hatched w-3 rounded-t-xs"
                  style={height(day.contacted)}
                />
                <div
                  className="w-3 rounded-t-xs bg-ink"
                  style={height(day.replied)}
                />
              </div>
              <span>{weekdayLabel(day.date)}</span>
            </div>
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>New contacts in the last 5 days</caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>Contacted</th>
            <th>Replied</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <td>{day.date}</td>
              <td>{day.contacted}</td>
              <td>{day.replied}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

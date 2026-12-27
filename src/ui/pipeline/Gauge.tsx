const TICKS = 41;
const CENTER = { x: 110, y: 108 };
const INNER = 78;
const OUTER = 102;

// Rounded so server and client print the same attribute values.
const point = (radius: number, angle: number) => ({
  x: Number((CENTER.x - radius * Math.cos(angle)).toFixed(2)),
  y: Number((CENTER.y - radius * Math.sin(angle)).toFixed(2)),
});

/** Half gauge made of tick marks; the filled share is the success rate. */
export function Gauge({ rate, label }: { rate: number; label: string }) {
  const percent = Math.round(rate * 100);
  const filled = Math.round(rate * TICKS);

  return (
    <figure
      className="relative w-56"
      role="meter"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg viewBox="0 0 220 112" aria-hidden className="w-full">
        {Array.from({ length: TICKS }, (_, i) => {
          const angle = (i / (TICKS - 1)) * Math.PI;
          const from = point(INNER, angle);
          const to = point(OUTER, angle);
          return (
            <line
              key={i}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={i < filled ? "#1b1b1b" : "#cbcbc4"}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <figcaption className="absolute inset-x-0 bottom-0 text-center">
        <span className="block text-2xl font-medium">{percent}%</span>
        <span className="text-xs text-soft">{label}</span>
      </figcaption>
    </figure>
  );
}

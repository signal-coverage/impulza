/**
 * A strip that goes round without end. The second list is what makes the loop
 * seamless; it is for the eye only.
 */
export function Marquee({
  label,
  seconds,
  className = "",
  children,
}: {
  label: string;
  seconds: number;
  className?: string;
  children: (copy: boolean) => React.ReactNode;
}) {
  return (
    <div
      className={`marquee ${className}`}
      style={{ "--seconds": `${seconds}s` } as React.CSSProperties}
    >
      <div className="marquee-track">
        <ul aria-label={label} className="marquee-set">
          {children(false)}
        </ul>
        <ul aria-hidden data-copy className="marquee-set">
          {children(true)}
        </ul>
      </div>
    </div>
  );
}

/**
 * A strip that goes round without end. The second list is what makes the loop
 * seamless; it is for the eye only.
 */
export function Marquee({
  label,
  seconds,
  pauses = false,
  className = "",
  children,
}: {
  label: string;
  seconds: number;
  /** Whether it stops under the pointer, to be read. */
  pauses?: boolean;
  className?: string;
  children: (copy: boolean) => React.ReactNode;
}) {
  return (
    <div
      className={`marquee ${pauses ? "marquee-pauses" : ""} ${className}`}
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

/** Impulza's mark, two strokes going up. app/icon.svg is the same drawing. */
export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={`shrink-0 ${className}`}>
      <rect width="32" height="32" rx="9" fill="#ff5a1f" />
      <path
        d="M8 16.5 16 8.5l8 8M8 23.5l8-8 8 8"
        fill="none"
        stroke="#1b1b1b"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

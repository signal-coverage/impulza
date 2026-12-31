import { Skeleton, Spinner } from "@heroui/react";

/** A spinner for when there is no shape to draw yet. */
export function Busy({
  label,
  className = "",
}: {
  label: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={`flex items-center justify-center gap-2 p-6 text-sm text-soft ${className}`}
    >
      <Spinner size="sm" color="current" />
      <span>{label}</span>
    </div>
  );
}

/** Rows standing where a list will be. */
export function ListSkeleton({
  label,
  rows = 5,
}: {
  label: string;
  rows?: number;
}) {
  return (
    <div
      aria-busy="true"
      // Shrinks in a grid: its bars are wider than a phone.
      className="min-w-0 divide-y divide-line rounded-xl border border-line bg-white"
    >
      <p role="status" className="sr-only">
        {label}
      </p>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} data-row className="flex items-center gap-4 px-4 py-4">
          <div className="grid min-w-0 flex-1 gap-2">
            <Skeleton className="h-3 w-40 max-w-full rounded-full" />
            <Skeleton className="h-2.5 w-64 max-w-full rounded-full" />
          </div>
          <Skeleton className="h-3 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** The business page before its data: a title and its two columns. */
export function DetailSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="grid gap-5">
      <p role="status" className="sr-only">
        {label}
      </p>
      <Skeleton className="h-7 w-56 max-w-full rounded-full" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {[0, 1].map((column) => (
          <div
            key={column}
            className="grid content-start gap-3 rounded-xl border border-line bg-white p-5"
          >
            <Skeleton className="h-4 w-32 rounded-full" />
            <Skeleton className="h-3 w-full rounded-full" />
            <Skeleton className="h-3 w-5/6 rounded-full" />
            <Skeleton className="h-3 w-2/3 rounded-full" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

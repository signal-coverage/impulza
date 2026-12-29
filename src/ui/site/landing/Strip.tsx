"use client";

import { useRef } from "react";

/** A row of cards that scrolls sideways, by hand or with its two buttons. */
export function Strip({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const row = useRef<HTMLUListElement>(null);
  const move = (direction: 1 | -1) =>
    row.current?.scrollBy({
      left: direction * row.current.clientWidth * 0.7,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });

  return (
    <div>
      <ul ref={row} aria-label={label} tabIndex={0} className="strip">
        {children}
      </ul>
      <div className="js-only mt-6 flex justify-center gap-3">
        {(
          [
            [-1, "Ver las anteriores", "←"],
            [1, "Ver las siguientes", "→"],
          ] as const
        ).map(([direction, name, arrow]) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            onClick={() => move(direction)}
            className="press grid size-12 place-items-center rounded-lg border border-ink text-xl"
          >
            <span aria-hidden>{arrow}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

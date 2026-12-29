import { Fragment } from "react";
import { DISPLAY } from "@/src/ui/site/styles";

/** A huge headline whose lines rise into place, one after the other. */
export function Display({
  as: Tag = "h2",
  lines,
  id,
  className = "",
}: {
  as?: "h1" | "h2" | "p";
  lines: string[];
  id?: string;
  className?: string;
}) {
  return (
    <Tag id={id} data-reveal="lines" className={`${DISPLAY} ${className}`}>
      {lines.map((line, index) => (
        <Fragment key={line}>
          <span
            className="display-line"
            style={{ "--i": index } as React.CSSProperties}
          >
            <span>{line}</span>
          </span>{" "}
        </Fragment>
      ))}
    </Tag>
  );
}

/** The order of an element among the ones that arrive with it. */
export const order = (index: number) =>
  ({ "--i": index }) as React.CSSProperties;

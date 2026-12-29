import type { SearchTarget } from "@/src/domain/types";

type Queued = Pick<SearchTarget, "active"> & {
  /** Text in the panel, which gets it as JSON. */
  lastRunAt: Date | string | null;
};

const ranAt = ({ lastRunAt }: Queued) =>
  lastRunAt ? new Date(lastRunAt).getTime() : 0;

/** The search queue: active targets, the least recently run first. */
export function nextTargets<T extends Queued = SearchTarget>(
  targets: T[],
): T[] {
  return targets
    .filter((target) => target.active)
    .sort((a, b) => ranAt(a) - ranAt(b));
}

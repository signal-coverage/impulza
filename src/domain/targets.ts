import type { SearchTarget } from "@/src/domain/types";

/** The search queue: active targets, the least recently run first. */
export function nextTargets(targets: SearchTarget[]): SearchTarget[] {
  return targets
    .filter((target) => target.active)
    .sort(
      (a, b) =>
        (a.lastRunAt?.getTime() ?? 0) - (b.lastRunAt?.getTime() ?? 0),
    );
}

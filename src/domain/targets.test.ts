import { describe, expect, it } from "vitest";
import { nextTargets } from "@/src/domain/targets";

const target = (id: string, active: boolean, lastRunAt: Date | null) => ({
  id,
  category: "bakery",
  zone: id,
  active,
  lastRunAt,
});

describe("nextTargets", () => {
  it("orders active targets by the oldest run, never run first", () => {
    const ordered = nextTargets([
      target("recent", true, new Date("2026-12-26T00:00:00Z")),
      target("off", false, null),
      target("old", true, new Date("2026-12-01T00:00:00Z")),
      target("never", true, null),
    ]);
    expect(ordered.map((t) => t.id)).toEqual(["never", "old", "recent"]);
  });
});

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

  it("reads run dates sent as text, as the panel gets them", () => {
    const ordered = nextTargets([
      { id: "recent", active: true, lastRunAt: "2026-12-26T00:00:00Z" },
      { id: "old", active: true, lastRunAt: "2026-12-01T00:00:00Z" },
    ]);
    expect(ordered.map((t) => t.id)).toEqual(["old", "recent"]);
  });
});

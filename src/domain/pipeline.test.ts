import { describe, expect, it } from "vitest";
import {
  matchesFilters,
  matchesQuery,
  matchesShow,
  NO_FILTERS,
  sortEntries,
  type SortEntry,
} from "@/src/domain/pipeline";

const business = {
  name: "Panadería Ñandú",
  phone: "+5491123456789",
  category: "gimnasio",
  zone: "Lanús",
  offer: "REDESIGN" as const,
};

describe("matchesQuery", () => {
  it.each([
    ["the name ignoring case and accents", "nandu"],
    ["the phone as people type it", "11 2345-6789"],
    ["the category", "Gimnas"],
    ["the zone", "lanus"],
    ["everything when empty", "  "],
  ])("matches %s", (_, query) => {
    expect(matchesQuery(business, query)).toBe(true);
  });

  it("matches nothing else", () => {
    expect(matchesQuery(business, "farmacia")).toBe(false);
    expect(matchesQuery(business, "999")).toBe(false);
  });

  it("copes with an unknown name and phone", () => {
    const unknown = { ...business, name: null, phone: null };
    expect(matchesQuery(unknown, "lanus")).toBe(true);
    expect(matchesQuery(unknown, "nandu")).toBe(false);
  });
});

describe("matchesFilters", () => {
  it.each([
    { offer: "REDESIGN" as const },
    { category: "gimnasio" },
    { zone: "Lanús" },
  ])("filters by %j", (filter) => {
    const filters = { ...NO_FILTERS, ...filter };
    expect(matchesFilters(business, filters)).toBe(true);
    const other = {
      offer: "LANDING" as const,
      category: "bakery",
      zone: "Palermo",
    };
    expect(matchesFilters(other, filters)).toBe(false);
  });

  it("keeps everything without filters", () => {
    expect(matchesFilters(business, NO_FILTERS)).toBe(true);
  });
});

describe("sortEntries", () => {
  const entry = (
    name: string | null,
    overrides: Partial<SortEntry> = {},
  ): SortEntry => ({
    name,
    contactedAt: null,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    messageCount: 0,
    ...overrides,
  });
  const day = (date: string) => new Date(`${date}T00:00:00Z`);
  const entries = [
    entry("b", { contactedAt: day("2026-12-02"), messageCount: 5 }),
    entry("c", { contactedAt: day("2026-12-03"), messageCount: 1 }),
    entry("a", { createdAt: day("2026-11-01"), messageCount: 3 }),
  ];
  const names = (list: SortEntry[]) => list.map((e) => e.name);

  it.each([
    ["newest", ["c", "b", "a"]],
    ["oldest", ["a", "b", "c"]],
    ["name", ["a", "b", "c"]],
    ["messages", ["b", "a", "c"]],
  ] as const)("sorts by %s", (sort, expected) => {
    expect(names(sortEntries(entries, sort))).toEqual(expected);
  });

  it("can reverse, without changing the input", () => {
    expect(names(sortEntries(entries, "newest", true))).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(names(entries)).toEqual(["b", "c", "a"]);
  });

  it("puts unknown names last in both directions, newest first", () => {
    const some = [
      entry(null, { createdAt: day("2026-11-01") }),
      entry("b"),
      entry(null, { createdAt: day("2026-12-05") }),
      entry("a"),
    ];
    const order = (reversed: boolean) =>
      sortEntries(some, "name", reversed).map(
        (e) => e.name ?? e.createdAt.toISOString().slice(0, 10),
      );
    expect(order(false)).toEqual(["a", "b", "2026-12-05", "2026-11-01"]);
    expect(order(true)).toEqual(["b", "a", "2026-12-05", "2026-11-01"]);
  });
});

describe("matchesShow", () => {
  const at = (
    state: "REPLIED" | "OPTED_OUT" | "DELIVERED",
    handoff = false,
  ) => ({ state, handoff });

  it("selects waiting handoffs, payments or a single state", () => {
    const waiting = at("REPLIED", true);
    const closed = at("OPTED_OUT", true);
    const paid = at("DELIVERED");
    expect(
      [waiting, closed, paid].map((b) => matchesShow(b, "waiting", false)),
    ).toEqual([true, false, false]);
    expect(matchesShow(closed, "waiting", true)).toBe(true);
    expect(matchesShow(paid, "paid", false)).toBe(true);
    expect(matchesShow(waiting, "REPLIED", false)).toBe(true);
    expect(matchesShow(waiting, "NEW", false)).toBe(false);
    expect(matchesShow(closed, "all", false)).toBe(true);
  });
});

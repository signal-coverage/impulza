import { describe, expect, it } from "vitest";
import { NO_FILTERS } from "@/src/domain/pipeline";
import {
  COLUMNS,
  filterChoices,
  missingNames,
  pickTarget,
} from "@/src/ui/pipeline/view";

describe("columns", () => {
  it("maps each column to the businesses it lists", () => {
    expect(COLUMNS.map((c) => [c.title, c.show])).toEqual([
      ["Contacted", "CONTACTED"],
      ["Negotiation", "REPLIED"],
      ["Preview sent", "PREVIEW_SENT"],
      ["Deal closed", "paid"],
    ]);
  });
});

describe("missingNames", () => {
  const search = { query: "nova", sort: "newest" as const };

  it("warns when a name search or order cannot see everyone", () => {
    expect(missingNames(3, search)).toBe(
      "3 businesses have no name loaded yet, so name search and name order skip them. Phone, category and zone are still searched.",
    );
    expect(missingNames(1, { query: "", sort: "name" })).toBe(
      "1 business has no name loaded yet, so name search and name order skip it. Phone, category and zone are still searched.",
    );
  });

  it.each([
    ["every name is known", 0, search],
    ["names are not used", 3, { query: " ", sort: "newest" as const }],
  ])("says nothing when %s", (_, unnamed, used) => {
    expect(missingNames(unnamed, used)).toBeNull();
  });
});

describe("filterChoices", () => {
  it("offers what businesses and targets have, once and in order", () => {
    expect(
      filterChoices(["panadería", "kiosco"], ["panadería", "florería"], ""),
    ).toEqual(["florería", "kiosco", "panadería"]);
  });

  it("keeps the current choice, even if nothing has it anymore", () => {
    expect(filterChoices(["kiosco"], [], "gimnasio")).toEqual([
      "gimnasio",
      "kiosco",
    ]);
  });
});

describe("pickTarget", () => {
  const target = { category: "panadería", zone: "Palermo" };
  const filters = { ...NO_FILTERS, query: "sol", offer: "LANDING" as const };

  it("filters by its category and zone, keeping the rest", () => {
    expect(pickTarget(filters, target)).toEqual({ ...filters, ...target });
  });

  it("lets go of the one already picked", () => {
    expect(pickTarget({ ...filters, ...target }, target)).toEqual(filters);
  });
});

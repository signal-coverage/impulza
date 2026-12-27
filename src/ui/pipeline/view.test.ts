import { describe, expect, it } from "vitest";
import { COLUMNS, missingNames } from "@/src/ui/pipeline/view";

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

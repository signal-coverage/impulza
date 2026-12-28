import { describe, expect, it } from "vitest";
import { designFor, designForPreview } from "@/src/domain/design";

describe("the automatic design", () => {
  it.each([
    ["florería", "EDITORIAL"],
    ["Panadería", "EDITORIAL"],
    ["cafetería", "EDITORIAL"],
    ["peluquería", "EDITORIAL"],
    ["centro de estética", "EDITORIAL"],
    ["óptica", "EDITORIAL"],
    ["gimnasio", "BOLD"],
    ["taller mecánico", "BOLD"],
    ["ferretería", "BOLD"],
    ["barbería", "BOLD"],
    ["pizzería", "BOLD"],
    ["veterinaria", "CLASSIC"],
    ["contador", "CLASSIC"],
    // "spa" is a word, not three letters inside another.
    ["espacio de coworking", "CLASSIC"],
    ["", "CLASSIC"],
  ])("goes by the category: %s", (category, design) => {
    expect(designFor(category)).toBe(design);
  });
});

describe("the design of the next preview", () => {
  const bakery = { category: "panadería" };

  it("is picked from the category the first time", () => {
    expect(designForPreview(bakery)).toBe("EDITORIAL");
  });

  it("stays as the last one the client was shown", () => {
    expect(designForPreview(bakery, { design: "BOLD" })).toBe("BOLD");
    // Shown before there was a choice.
    expect(designForPreview(bakery, {})).toBe("CLASSIC");
  });

  it("is the owner's when they chose one", () => {
    expect(
      designForPreview({ ...bakery, design: "BOLD" }, { design: "CLASSIC" }),
    ).toBe("BOLD");
  });
});

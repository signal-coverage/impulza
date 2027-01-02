import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES } from "@/src/domain/messages";
import {
  draftProblems,
  editProblem,
  languageLabel,
  TEMPLATE_LANGUAGES,
  templateLabel,
  templateName,
  type TemplateDraft,
} from "@/src/domain/template";

const draft = (overrides: Partial<TemplateDraft> = {}): TemplateDraft => ({
  name: "impulza_hola",
  language: "es_AR",
  category: "MARKETING",
  header: "",
  body: "¡Hola, {{1}}! Soy Zoe.",
  footer: "",
  example: "Panadería La Espiga",
  ...overrides,
});

describe("draftProblems", () => {
  it("accepts a body with the business name in it", () => {
    expect(draftProblems(draft())).toEqual([]);
    expect(
      draftProblems(draft({ header: "Impulza", footer: "Zoe, de Impulza" })),
    ).toEqual([]);
  });

  it.each(Object.values(DEFAULT_TEMPLATES))(
    "accepts Impulza's own $name",
    ({ name, language, text }) => {
      expect(draftProblems(draft({ name, language, body: text }))).toEqual([]);
    },
  );

  it.each([
    ["an empty name", { name: "" }, /name/i],
    ["capitals in the name", { name: "Hola" }, /lowercase/],
    ["spaces in the name", { name: "hola mundo" }, /lowercase/],
    ["an accent in the name", { name: "presentación" }, /lowercase/],
    ["a name too long", { name: "a".repeat(513) }, /512/],
    ["a language that is no code", { language: "spanish" }, /language/i],
    ["no body", { body: "  " }, /body/i],
    ["a body too long", { body: `Hola {{1}} ${"a".repeat(1024)}.` }, /1024/],
    ["no variable", { body: "Hola." }, /\{\{1\}\} exactly once/],
    ["the variable twice", { body: "A {{1}} b {{1}} c" }, /exactly once/],
    ["a second variable", { body: "A {{1}} b {{2}} c" }, /only variable/],
    ["a named variable", { body: "A {{name}} b" }, /only variable/],
    ["a variable first", { body: "{{1}}, hola." }, /start or end/],
    ["a variable last", { body: "Hola, {{1}}" }, /start or end/],
    ["a long header", { header: "a".repeat(61) }, /header.*60/i],
    ["a variable in the header", { header: "{{1}}" }, /header/i],
    ["a header on two lines", { header: "a\nb" }, /header/i],
    ["a long footer", { footer: "a".repeat(61) }, /footer.*60/i],
    ["a variable in the footer", { footer: "Para {{1}}" }, /footer/i],
    ["no example", { example: " " }, /example/i],
    ["an example on two lines", { example: "a\nb" }, /example/i],
  ])("refuses %s", (_, overrides, message) => {
    expect(draftProblems(draft(overrides)).join(" ")).toMatch(message);
  });
});

describe("editProblem", () => {
  const template = {
    status: "APPROVED",
    category: "MARKETING",
    editBlocker: null as string | null,
  };

  it.each(["APPROVED", "REJECTED", "PAUSED"])("allows a %s one", (status) => {
    expect(editProblem({ ...template, status })).toBeNull();
  });

  it.each(["PENDING", "IN_APPEAL", "DISABLED", "PENDING_DELETION", ""])(
    "refuses a %s one",
    (status) => {
      expect(editProblem({ ...template, status })).toMatch(
        /approved, rejected or paused/i,
      );
    },
  );

  it("refuses what the form cannot show", () => {
    expect(editProblem({ ...template, editBlocker: "It has a video." })).toBe(
      "It has a video.",
    );
  });

  it("keeps the category of an approved one", () => {
    expect(editProblem(template, "UTILITY")).toMatch(/category/i);
    expect(editProblem(template, "MARKETING")).toBeNull();
    expect(
      editProblem({ ...template, status: "REJECTED" }, "UTILITY"),
    ).toBeNull();
  });
});

describe("templateLabel", () => {
  it.each([
    ["impulza_presentacion_zoe", "Presentacion zoe"],
    ["otra_cosa", "Otra cosa"],
    ["impulzando_ventas", "Impulzando ventas"],
    ["impulza_2027", "2027"],
    // Nothing left to say: the name as it is beats an empty one.
    ["impulza", "Impulza"],
  ])("reads %s as %s", (name, label) => {
    expect(templateLabel(name)).toBe(label);
  });
});

describe("templateName", () => {
  it.each([
    ["Spring promo", "impulza_spring_promo"],
    ["  Presentación   de Zoé! ", "impulza_presentacion_de_zoe"],
    ["Año 2027 - 2x1", "impulza_ano_2027_2x1"],
    ["Impulza spring", "impulza_spring"],
    ["impulza_impulza_spring", "impulza_spring"],
    ["Impulzando ventas", "impulza_impulzando_ventas"],
    ["", ""],
    [" ¡! ", ""],
    ["Impulza", ""],
  ])("writes %j as %j", (typed, name) => {
    expect(templateName(typed)).toBe(name);
  });
});

describe("languageLabel", () => {
  it.each([
    ["es_AR", "Español AR"],
    ["es_MX", "Español MX"],
    ["es", "Español"],
    ["en_US", "English US"],
    ["pt_BR", "Português BR"],
    // Not offered here, but an account's template may have it.
    ["fr_FR", "Français FR"],
    // Not a code: shown as it is.
    ["", ""],
  ])("reads %j as %j", (code, label) => {
    expect(languageLabel(code)).toBe(label);
  });

  it("offers Spanish first, then English and Portuguese", () => {
    expect(TEMPLATE_LANGUAGES.map((code) => code.slice(0, 2)).join()).toMatch(
      /^(es,)+(en,)+pt(,pt)*$/,
    );
    expect(TEMPLATE_LANGUAGES[0]).toBe("es_AR");
  });
});

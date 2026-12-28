import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeTemplates } from "@/src/adapters/memory/fakes";
import { createMemoryStore } from "@/src/adapters/memory/store";
import {
  chooseTemplate,
  createTemplates,
  TemplateChoiceError,
} from "@/src/application/templates";
import { NOW } from "@/src/application/testFixtures";
import { DEFAULT_TEMPLATES } from "@/src/domain/messages";
import { NotConfiguredError } from "@/src/ports/errors";
import { DEFAULT_SETTINGS } from "@/src/ports/store";
import {
  TemplateListError,
  type MessageTemplate,
  type TemplateCatalog,
} from "@/src/ports/templates";
import { unconfigured } from "@/src/server/unconfigured";

afterEach(() => vi.restoreAllMocks());

const meta = (
  name: string,
  text = "¡Hola, {{1}}!",
  overrides: Partial<MessageTemplate> = {},
): MessageTemplate => ({
  name,
  language: "es_AR",
  status: "APPROVED",
  category: "MARKETING",
  text,
  problem: null,
  ...overrides,
});

function clock(start = NOW) {
  let now = start;
  return {
    now: () => now,
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
  };
}

const chosen = { name: "elegida", language: "en", text: "Chosen {{1}}" };
const withChoice = { ...DEFAULT_SETTINGS, templates: { FIRST: chosen } };
const env = { whatsappTemplateName: "del_entorno" };

describe("which template is sent", () => {
  it.each([
    ["FIRST", "impulza_presentacion_zoe"],
    ["FOLLOW_UP", "impulza_seguimiento"],
    ["RESUME", "impulza_retomar_charla"],
  ] as const)("is Impulza's own for %s by default", async (purpose, name) => {
    const templates = createTemplates({ clock: clock() });
    expect(await templates.forSending(DEFAULT_SETTINGS, purpose)).toEqual({
      name,
      language: "es_AR",
      text: DEFAULT_TEMPLATES[purpose].text,
    });
  });

  it("is the one in WHATSAPP_TEMPLATE_NAME for the first message", async () => {
    const templates = createTemplates({ clock: clock(), env });
    expect(
      await templates.forSending(DEFAULT_SETTINGS, "FIRST"),
    ).toMatchObject({ name: "del_entorno", language: "es_AR" });
    // Only the first message has that variable.
    expect(
      await templates.forSending(DEFAULT_SETTINGS, "FOLLOW_UP"),
    ).toMatchObject({ name: "impulza_seguimiento" });
  });

  it("is the one chosen in Settings over everything else", async () => {
    const templates = createTemplates({ clock: clock(), env });
    expect(await templates.forSending(withChoice, "FIRST")).toEqual(chosen);
  });

  it("takes the language variable for the first message", async () => {
    const templates = createTemplates({
      clock: clock(),
      env: { whatsappTemplateLanguage: "es" },
    });
    expect(
      await templates.forSending(DEFAULT_SETTINGS, "FIRST"),
    ).toMatchObject({ name: "impulza_presentacion_zoe", language: "es" });
  });
});

describe("the text kept in the history", () => {
  it("is the one Meta has now, when the list can be read", async () => {
    const templates = createTemplates({
      clock: clock(),
      catalog: createFakeTemplates([
        meta("impulza_presentacion_zoe", "Nuevo texto, {{1}}"),
        meta("impulza_presentacion_zoe", "Other", { language: "en" }),
      ]),
    });
    expect(
      (await templates.forSending(DEFAULT_SETTINGS, "FIRST")).text,
    ).toBe("Nuevo texto, {{1}}");
  });

  it("is read from Meta for a template named only in the variable", async () => {
    const templates = createTemplates({
      clock: clock(),
      env,
      catalog: createFakeTemplates([meta("del_entorno", "Env {{1}}")]),
    });
    expect(
      (await templates.forSending(DEFAULT_SETTINGS, "FIRST")).text,
    ).toBe("Env {{1}}");
  });

  // The default text must not be shown for another template.
  it.each([
    ["without a list", undefined],
    ["when the list fails", unconfigured<TemplateCatalog>("Templates")],
  ])("says so when it is unknown %s", async (_, catalog) => {
    const templates = createTemplates({ clock: clock(), env, catalog });
    const { text } = await templates.forSending(DEFAULT_SETTINGS, "FIRST");
    expect(text).toBe(
      '[Template "del_entorno" (es_AR): its text could not be read]',
    );
  });

  it("asks Meta at most once every ten minutes", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const time = clock();
    const list = vi.fn(async (): Promise<MessageTemplate[]> => {
      throw new TemplateListError("no permission");
    });
    const templates = createTemplates({ clock: time, catalog: { list } });
    await templates.forSending(DEFAULT_SETTINGS, "FIRST");
    await templates.forSending(DEFAULT_SETTINGS, "RESUME");
    expect(list).toHaveBeenCalledTimes(1);

    time.advance(10 * 60_000);
    await templates.forSending(DEFAULT_SETTINGS, "FIRST");
    expect(list).toHaveBeenCalledTimes(2);
  });
});

describe("the overview for the panel", () => {
  it("shows what each purpose sends and every template", async () => {
    const list = [meta("elegida", "Chosen now {{1}}", { language: "en" })];
    const templates = createTemplates({
      clock: clock(),
      env,
      catalog: createFakeTemplates(list),
    });
    const overview = await templates.overview(withChoice);
    expect(overview.available).toEqual(list);
    expect(overview.error).toBeNull();
    expect(overview.current[0]).toEqual({
      purpose: "FIRST",
      name: "elegida",
      language: "en",
      source: "SETTINGS",
      status: "APPROVED",
      text: "Chosen now {{1}}",
      fallback: { name: "del_entorno", language: "es_AR", source: "ENV" },
    });
    expect(overview.current[1]).toMatchObject({
      purpose: "FOLLOW_UP",
      name: "impulza_seguimiento",
      source: "DEFAULT",
      status: null,
      text: DEFAULT_TEMPLATES.FOLLOW_UP.text,
    });
  });

  it.each([
    [
      "Meta refuses",
      new TemplateListError("Meta refused the template list."),
      "Meta refused the template list.",
    ],
    [
      "there is no account id",
      new NotConfiguredError("Template list"),
      "Set WHATSAPP_BUSINESS_ACCOUNT_ID to list the templates of your account.",
    ],
  ])("still says what is sent when %s", async (_, failure, message) => {
    const templates = createTemplates({
      clock: clock(),
      catalog: {
        list: async () => {
          throw failure;
        },
      },
    });
    const overview = await templates.overview(DEFAULT_SETTINGS);
    expect(overview).toMatchObject({ available: null, error: message });
    expect(overview.current).toHaveLength(3);
  });
});

describe("chooseTemplate", () => {
  const setup = (list: MessageTemplate[]) => ({
    store: createMemoryStore(),
    templates: createTemplates({
      clock: clock(),
      catalog: createFakeTemplates(list),
    }),
  });
  const ref = { name: "otra", language: "es_AR" };

  it("keeps the name, language and text of an approved template", async () => {
    const deps = setup([meta("otra", "Otra {{1}}")]);
    await chooseTemplate(deps, "RESUME", ref);
    await chooseTemplate(deps, "FIRST", ref);
    expect((await deps.store.getSettings()).templates).toEqual({
      RESUME: { ...ref, text: "Otra {{1}}" },
      FIRST: { ...ref, text: "Otra {{1}}" },
    });
  });

  it("goes back to the default", async () => {
    const deps = setup([]);
    await deps.store.updateSettings({
      templates: { FIRST: chosen, RESUME: chosen },
    });
    await chooseTemplate(deps, "FIRST", null);
    expect((await deps.store.getSettings()).templates).toEqual({
      RESUME: chosen,
    });
  });

  it.each([
    ["is not on the account", []],
    ["is in another language", [meta("otra", "{{1}}", { language: "en" })]],
    ["is not approved", [meta("otra", "{{1}}", { status: "PENDING" })]],
    ["needs more than the name", [meta("otra", "{{1}}", { problem: "No." })]],
  ])("refuses one that %s", async (_, list) => {
    const deps = setup(list);
    await expect(chooseTemplate(deps, "FIRST", ref)).rejects.toThrow(
      TemplateChoiceError,
    );
    expect((await deps.store.getSettings()).templates).toEqual({});
  });
});

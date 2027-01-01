import { describe, expect, it, vi } from "vitest";
import { createWhatsAppTemplates } from "@/src/adapters/whatsapp/templates";
import { TemplateListError, TemplateWriteError } from "@/src/ports/templates";

const config = { token: "secret-token", businessAccountId: "555" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function setup(...responses: Array<() => Response>) {
  const fetchFn = vi.fn<typeof fetch>();
  for (const response of responses) {
    fetchFn.mockImplementationOnce(async () => response());
  }
  return { fetchFn, catalog: createWhatsAppTemplates(config, fetchFn) };
}

const body = (text: string) => ({ type: "BODY", text });

const template = (overrides: Record<string, unknown> = {}) => ({
  id: "1",
  name: "hola",
  language: "es_AR",
  status: "APPROVED",
  category: "MARKETING",
  parameter_format: "POSITIONAL",
  components: [body("¡Hola, {{1}}!")],
  ...overrides,
});

const listed = async (...templates: object[]) =>
  setup(() => json({ data: templates })).catalog.list();

describe("WhatsApp template list", () => {
  it("asks the account for its templates", async () => {
    const { catalog, fetchFn } = setup(() => json({ data: [template()] }));
    expect(await catalog.list()).toEqual([
      {
        id: "1",
        name: "hola",
        language: "es_AR",
        status: "APPROVED",
        category: "MARKETING",
        text: "¡Hola, {{1}}!",
        problem: null,
        content: {
          header: "",
          body: "¡Hola, {{1}}!",
          footer: "",
          example: "",
        },
        buttons: [],
        editBlocker: null,
      },
    ]);

    const [url, init] = fetchFn.mock.calls[0];
    const asked = new URL(String(url));
    expect(asked.origin + asked.pathname).toBe(
      "https://graph.facebook.com/v26.0/555/message_templates",
    );
    expect(asked.searchParams.get("fields")).toBe(
      "name,language,status,category,parameter_format,components",
    );
    expect(asked.searchParams.get("limit")).toBe("100");
    expect(asked.searchParams.has("after")).toBe(false);
    expect(init?.headers).toEqual({ Authorization: "Bearer secret-token" });
  });

  it("follows the cursor while there is a next page", async () => {
    const { catalog, fetchFn } = setup(
      () =>
        json({
          data: [template({ name: "a" })],
          paging: { cursors: { after: "c1" }, next: "https://ignored" },
        }),
      // The last page still carries a cursor, but no next.
      () =>
        json({
          data: [template({ name: "b" })],
          paging: { cursors: { after: "c2" } },
        }),
    );
    expect((await catalog.list()).map((t) => t.name)).toEqual(["a", "b"]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(
      new URL(String(fetchFn.mock.calls[1][0])).searchParams.get("after"),
    ).toBe("c1");
  });

  it("joins the header, body and footer into the text sent", async () => {
    const [found] = await listed(
      template({
        components: [
          { type: "HEADER", format: "TEXT", text: "Impulza" },
          body("Hola {{1}}"),
          { type: "FOOTER", text: "Zoe, de Impulza" },
          {
            type: "BUTTONS",
            buttons: [
              { type: "QUICK_REPLY", text: "Sí" },
              { type: "URL", text: "Web", url: "https://impulza.example" },
              { type: "PHONE_NUMBER", text: "Llamar", phone_number: "+54" },
            ],
          },
        ],
      }),
    );
    expect(found).toMatchObject({
      text: "Impulza\n\nHola {{1}}\n\nZoe, de Impulza",
      problem: null,
    });
  });

  it.each([
    ["no parameter", { components: [body("Hola")] }],
    ["two parameters", { components: [body("{{1}} {{2}}")] }],
    ["a named parameter", { components: [body("{{name}}")] }],
    ["named format", { parameter_format: "NAMED" }],
    ["no body", { components: [] }],
    [
      "a header parameter",
      {
        components: [
          { type: "HEADER", format: "TEXT", text: "{{1}}" },
          body("{{1}}"),
        ],
      },
    ],
    [
      "a header image",
      { components: [{ type: "HEADER", format: "IMAGE" }, body("{{1}}")] },
    ],
    [
      "a button with a variable",
      {
        components: [
          body("{{1}}"),
          {
            type: "BUTTONS",
            buttons: [{ type: "URL", url: "https://x/{{1}}" }],
          },
        ],
      },
    ],
    [
      "a copy code button",
      {
        components: [
          body("{{1}}"),
          { type: "BUTTONS", buttons: [{ type: "COPY_CODE" }] },
        ],
      },
    ],
    [
      "a carousel",
      { components: [body("{{1}}"), { type: "CAROUSEL", cards: [] }] },
    ],
    ["authentication", { category: "AUTHENTICATION" }],
  ])("says why one with %s cannot be used", async (_, overrides) => {
    const [found] = await listed(template(overrides));
    expect(found.problem).toEqual(expect.any(String));
  });

  it.each([
    [400, 100, /whatsapp_business_management/],
    [403, 200, /whatsapp_business_management/],
    [400, 10, /whatsapp_business_management/],
    [401, 190, /WhatsApp access token/],
    [500, 1, /500/],
  ])("explains status %i with code %i", async (status, code, message) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { catalog } = setup(() => json({ error: { code } }, status));
    const failure = await catalog.list().catch((error) => error);
    expect(failure).toBeInstanceOf(TemplateListError);
    expect(failure.message).toMatch(message);
    expect(failure.message).not.toContain("secret-token");
    // No variable ID reaches the panel.
    expect(failure.message).not.toMatch(/\b[A-Z0-9]+(_[A-Z0-9]+)+\b/);
  });

  it.each([
    [
      "the network fails",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
    ["the answer is not a list", () => json({})],
  ])("fails clearly when %s", async (_, response) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { catalog } = setup(response);
    await expect(catalog.list()).rejects.toThrow(TemplateListError);
  });
});

describe("what can be edited", () => {
  it("reads the parts the panel writes and keeps the buttons", async () => {
    const buttons = [{ type: "QUICK_REPLY", text: "Sí" }];
    const [found] = await listed(
      template({
        components: [
          { type: "HEADER", format: "TEXT", text: "Impulza" },
          {
            ...body("Hola {{1}}, soy Zoe."),
            example: { body_text: [["La Espiga"]] },
          },
          { type: "FOOTER", text: "Zoe, de Impulza" },
          { type: "BUTTONS", buttons },
        ],
      }),
    );
    expect(found).toMatchObject({
      content: {
        header: "Impulza",
        body: "Hola {{1}}, soy Zoe.",
        footer: "Zoe, de Impulza",
        example: "La Espiga",
      },
      buttons,
      editBlocker: null,
    });
  });

  it.each([
    [
      "a header image",
      { components: [{ type: "HEADER", format: "IMAGE" }, body("{{1}}")] },
    ],
    [
      "a header variable",
      {
        components: [
          { type: "HEADER", format: "TEXT", text: "{{1}}" },
          body("{{1}}"),
        ],
      },
    ],
    ["named variables", { parameter_format: "NAMED" }],
    ["authentication", { category: "AUTHENTICATION" }],
    [
      "a carousel",
      { components: [body("{{1}}"), { type: "CAROUSEL", cards: [] }] },
    ],
  ])("leaves one with %s to WhatsApp Manager", async (_, overrides) => {
    const [found] = await listed(template(overrides));
    expect(found.editBlocker).toMatch(/WhatsApp Manager/);
  });
});

const draft = {
  name: "nueva",
  language: "es_AR",
  category: "MARKETING" as const,
  header: "Impulza",
  body: "¡Hola, {{1}}! Soy Zoe.",
  footer: "",
  example: "La Espiga",
};

const sent = (fetchFn: ReturnType<typeof setup>["fetchFn"]) => {
  const [url, init] = fetchFn.mock.calls[0];
  return {
    url: String(url),
    method: init?.method,
    headers: init?.headers,
    body: JSON.parse(String(init?.body)),
  };
};

describe("creating a template", () => {
  it("asks the account for it, with an example for the variable", async () => {
    const { catalog, fetchFn } = setup(() =>
      json({ id: "9", status: "PENDING" }),
    );
    expect(await catalog.create(draft)).toEqual({ status: "PENDING" });
    expect(sent(fetchFn)).toEqual({
      url: "https://graph.facebook.com/v26.0/555/message_templates",
      method: "POST",
      headers: {
        Authorization: "Bearer secret-token",
        "Content-Type": "application/json",
      },
      body: {
        name: "nueva",
        language: "es_AR",
        category: "MARKETING",
        parameter_format: "POSITIONAL",
        components: [
          { type: "HEADER", format: "TEXT", text: "Impulza" },
          {
            type: "BODY",
            text: "¡Hola, {{1}}! Soy Zoe.",
            example: { body_text: [["La Espiga"]] },
          },
        ],
      },
    });
  });
});

describe("editing a template", () => {
  const content = { ...draft, header: "", footer: "Zoe" };

  it("replaces every component, buttons included", async () => {
    const buttons = [{ type: "QUICK_REPLY", text: "Sí" }];
    const { catalog, fetchFn } = setup(() => json({ success: true }));
    await catalog.edit("123", { category: null, content, buttons });
    expect(sent(fetchFn)).toMatchObject({
      url: "https://graph.facebook.com/v26.0/123",
      method: "POST",
      body: {
        components: [
          {
            type: "BODY",
            text: "¡Hola, {{1}}! Soy Zoe.",
            example: { body_text: [["La Espiga"]] },
          },
          { type: "FOOTER", text: "Zoe" },
          { type: "BUTTONS", buttons },
        ],
      },
    });
    expect(sent(fetchFn).body).not.toHaveProperty("category");
    expect(sent(fetchFn).body).not.toHaveProperty("name");
  });

  it("sends the category only when it changes", async () => {
    const { catalog, fetchFn } = setup(() => json({ success: true }));
    await catalog.edit("123", { category: "UTILITY", content, buttons: [] });
    expect(sent(fetchFn).body.category).toBe("UTILITY");
  });
});

describe("when Meta refuses a template", () => {
  const failure = async (response: () => Response) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { catalog } = setup(response);
    return catalog.create(draft).catch((error) => error);
  };

  it("passes on what Meta says to the person", async () => {
    const error = await failure(() =>
      json(
        {
          error: {
            code: 100,
            message: "Invalid parameter",
            error_user_title: "Template name already exists",
            error_user_msg: "There is already Spanish content for this one.",
          },
        },
        400,
      ),
    );
    expect(error).toBeInstanceOf(TemplateWriteError);
    expect(error.message).toBe(
      "Meta refused the template. Template name already exists: There is already Spanish content for this one.",
    );
  });

  it("falls back to Meta's technical message", async () => {
    const error = await failure(() =>
      json({ error: { code: 100, message: "Invalid parameter" } }, 400),
    );
    expect(error.message).toBe("Meta refused the template. Invalid parameter");
  });

  it("points at the token when it is the problem", async () => {
    const error = await failure(() => json({ error: { code: 190 } }, 401));
    expect(error.message).toBe(
      "Meta refused the token. Check the WhatsApp access token.",
    );
    expect(error.message).not.toContain("secret-token");
  });

  it("says the outcome is unknown when there is no answer", async () => {
    const error = await failure(() => {
      throw new TypeError("fetch failed");
    });
    expect(error).toBeInstanceOf(TemplateWriteError);
    expect(error.message).toMatch(/not known whether/);
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FAKE_TEMPLATES } from "@/src/adapters/memory/fakes";
import type { AppRouter } from "@/src/server/trpc/router";
import { ResumeChat } from "@/src/ui/business/ResumeChat";
import { TemplateChoices } from "@/src/ui/settings/TemplateChoices";
import { TemplateForm } from "@/src/ui/settings/TemplateForm";
import { TemplateList } from "@/src/ui/settings/TemplateList";
import { TemplatePreview } from "@/src/ui/settings/TemplatePreviewDialog";
import { TRPCProvider, type Outputs } from "@/src/ui/trpc";

function render(node: ReactNode): string {
  const client = createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://unused" })],
  });
  const queryClient = new QueryClient();
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={client} queryClient={queryClient}>
        {node}
      </TRPCProvider>
    </QueryClientProvider>,
  );
}

type Overview = Outputs["templates"]["get"];

const current: Overview["current"][number] = {
  purpose: "FIRST",
  name: "impulza_presentacion_zoe",
  language: "es_AR",
  source: "DEFAULT",
  status: "APPROVED",
  text: "¡Hola, {{1}}!",
  fallback: {
    name: "impulza_presentacion_zoe",
    language: "es_AR",
    source: "DEFAULT",
  },
};

const overview = (
  item: Partial<Overview["current"][number]> = {},
  rest: Partial<Overview> = {},
): Overview => ({
  current: [{ ...current, ...item }],
  available: FAKE_TEMPLATES,
  error: null,
  editable: true,
  ...rest,
});

const choices = (value: Overview) =>
  render(
    <TemplateChoices overview={value} disabled={false} onChoose={() => {}} />,
  );

describe("TemplateChoices", () => {
  it("offers only approved templates that take just the name", () => {
    const html = choices(
      overview(
        {},
        {
          available: [
            ...FAKE_TEMPLATES,
            { ...FAKE_TEMPLATES[0], name: "con_imagen", problem: "Media." },
          ],
        },
      ),
    );
    const options = html.match(/<option[^>]*>[^<]*<\/option>/g)!.join("");
    expect(options).toContain("Presentacion corta (Español AR)");
    expect(options).not.toContain("Promo");
    expect(options).not.toContain("Con imagen");
  });

  it("uses HeroUI's select, with readable names", () => {
    const html = choices(overview({ source: "SETTINGS" }));
    expect(html).toContain('data-slot="select-trigger"');
    expect(textOf(html)).toContain("Presentacion zoe (Español AR)");
    expect(textOf(html)).not.toContain("_zoe");
    expect(textOf(html)).not.toContain("es_AR");
  });

  it("offers a preview beside each one, with no text inline", () => {
    const html = choices(overview({}, { available: null }));
    expect(html).toContain('aria-label="Preview First message"');
    expect(textOf(html)).not.toContain("¡Hola, {{1}}!");
  });

  it("shows that a choice is being saved", () => {
    const html = render(
      <TemplateChoices
        overview={overview()}
        disabled
        saving="FIRST"
        onChoose={() => {}}
      />,
    );
    expect(html).toContain('data-slot="spinner"');
    expect(choices(overview())).not.toContain('data-slot="spinner"');
  });

  it("names the environment variable it falls back to", () => {
    const html = choices(
      overview({
        fallback: { name: "otra", language: "es_AR", source: "ENV" },
      }),
    );
    expect(html).toContain("Set in deployment: Otra (Español AR)");
  });

  it("warns when what is sent is not approved", () => {
    expect(choices(overview({ status: "PAUSED" }))).toContain(
      "Meta reports it as PAUSED",
    );
    expect(choices(overview({ status: null }))).toContain("not on the account");
  });

  it("keeps showing the choice when the list cannot be read", () => {
    const html = choices(
      overview(
        { source: "SETTINGS", name: "elegida", status: null },
        { available: null, error: "Meta refused the template list." },
      ),
    );
    expect(html).toContain("Meta refused the template list.");
    expect(html).toContain("Sending keeps working");
    expect(html).toContain("Elegida (Español AR)");
    expect(html).not.toContain("not on the account");
  });
});

describe("ResumeChat", () => {
  it("is absent when resuming does not apply", () => {
    expect(render(<ResumeChat id="b1" state={null} handoff={false} />)).toBe(
      "",
    );
  });

  it("offers it once", () => {
    const ready = render(<ResumeChat id="b1" state="READY" handoff={false} />);
    expect(ready).toContain("Resume chat");
    expect(ready).not.toContain("disabled");
    const used = render(<ResumeChat id="b1" state="USED" handoff={false} />);
    expect(used).toContain("disabled");
    expect(used).toContain("Already sent");
  });

  it("warns that a taken-over chat gets no automatic answer", () => {
    expect(render(<ResumeChat id="b1" state="READY" handoff />)).toContain(
      "release it",
    );
  });
});

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("TemplatePreview", () => {
  const preview = (item: Partial<Overview["current"][number]>, rest = {}) =>
    render(<TemplatePreview current={overview(item).current[0]} {...rest} />);
  const listed = {
    ...FAKE_TEMPLATES[0],
    content: {
      header: "Impulza",
      body: "Hola {{1}}, soy Zoe.",
      footer: "Zoe",
      example: "La Espiga",
    },
  };

  it("shows the message as a business gets it", () => {
    const html = preview({}, { available: [listed] });
    const text = textOf(html);
    expect(text).toContain("Preview of Presentacion zoe (Español AR)");
    expect(text).toContain("Impulza Hola La Espiga, soy Zoe. Zoe");
    // A long one is scrolled to in the modal's body, keyboard included.
    expect(html).toMatch(/<div[^>]*data-slot="modal-body"[^>]*tabindex="0"/);
  });

  it.each([
    ["the list cannot be read", { available: null }],
    ["it is not on the account", { available: [] }],
  ])("shows the text kept here when %s", (_, rest) => {
    expect(textOf(preview({}, rest))).toContain("¡Hola, {{1}}!");
  });

  it("says so when nothing knows the text", () => {
    expect(textOf(preview({ text: null }, { available: null }))).toContain(
      "The text of this template cannot be read",
    );
  });
});

describe("TemplateList", () => {
  const [approved] = FAKE_TEMPLATES;
  const list = (templates: typeof FAKE_TEMPLATES) =>
    render(<TemplateList templates={templates} onEdit={() => {}} />);
  const rows = (templates: typeof FAKE_TEMPLATES) =>
    list(templates).split("<li").slice(1);

  const chips = (row: string) =>
    [...row.matchAll(/data-slot="chip-label"[^>]*>([^<]*)</g)].map(
      (match) => match[1],
    );

  it("shows name, language and why it cannot be used", () => {
    const [row] = rows([{ ...approved, problem: "Media." }]);
    const text = textOf(row);
    expect(text).toContain("Presentacion zoe (Español AR)");
    expect(text).not.toContain(approved.name);
    expect(text).not.toContain("es_AR");
    expect(text).toContain("Media.");
  });

  it("lists every one with its status and category, without their text", () => {
    const all = rows([
      approved,
      { ...approved, name: "en_revision", status: "PENDING" },
      { ...approved, name: "rechazada", status: "REJECTED" },
      { ...approved, name: "pausada", status: "PAUSED", category: "UTILITY" },
    ]);
    expect(all.map(chips)).toEqual([
      ["Approved", "Marketing"],
      ["Pending", "Marketing"],
      ["Rejected", "Marketing"],
      ["Paused", "Utility"],
    ]);
    expect(textOf(all.join(""))).not.toContain("Te contactamos porque");
    expect(all.join("")).not.toContain('data-slot="scroll-shadow"');
  });

  it("marks the ones in use", () => {
    const html = render(
      <TemplateList
        templates={[approved]}
        inUse={{ [`${approved.name}|es_AR`]: ["First message", "Follow-up"] }}
      />,
    );
    expect(textOf(html)).toContain("In use: First message, Follow-up");
    expect(textOf(rows([approved])[0])).not.toContain("In use:");
  });

  it("offers editing only where Meta allows it", () => {
    const [editable, pending, elsewhere] = rows([
      approved,
      { ...approved, name: "en_revision", status: "PENDING" },
      { ...approved, name: "con_video", editBlocker: "It has a video." },
    ]);
    expect(editable).toContain(
      'aria-label="Edit Presentacion zoe (Español AR)"',
    );
    expect(pending).not.toContain('aria-label="Edit');
    expect(textOf(pending)).toContain("approved, rejected or paused");
    expect(elsewhere).not.toContain('aria-label="Edit');
    expect(textOf(elsewhere)).toContain("It has a video.");
  });

  it("says when the account has none", () => {
    expect(list([])).toContain("No templates yet.");
  });
});

const disabledSelect = /<button[^>]*data-slot="select-trigger"[^>]*disabled=""/;

describe("TemplateForm", () => {
  const form = (template?: (typeof FAKE_TEMPLATES)[number]) =>
    render(
      <TemplateForm
        template={template}
        onSaved={() => {}}
        onCancel={() => {}}
      />,
    );

  it("asks for everything a new template needs", () => {
    const html = form();
    const text = textOf(html);
    for (const label of [
      "Name",
      "Language",
      "Category",
      "Header",
      "Body",
      "Example business name",
      "Footer",
    ]) {
      expect(text).toContain(label);
    }
    expect(text).toContain("{{1}}");
    expect(text).toContain("Send for review");
    // Readable to choose, the code to send.
    expect(html).toContain(
      '<option value="es_AR" selected="">Español AR</option>',
    );
    expect(html).toContain('<option value="pt_BR">Português BR</option>');
    expect(html).toContain('data-slot="modal-body"');
    expect(html).toContain('data-slot="select-trigger"');
    expect(text).not.toContain("underscore");
  });

  it("locks what Meta does not let an edit change", () => {
    const [approved] = FAKE_TEMPLATES;
    const html = form(approved);
    expect(html).not.toContain('value="es_AR"');
    expect(textOf(html)).not.toContain("es_AR");
    expect(textOf(html)).toContain("Edit Presentacion zoe (Español AR)");
    // The category of an approved one is fixed.
    expect(html).toMatch(disabledSelect);
    expect(textOf(html)).toContain("once every 24 hours");
    expect(textOf(html)).toContain("10 times in 30 days");
    expect(textOf(html)).toContain("Save changes");
  });

  it("lets a rejected one change category, with no edit limit", () => {
    const html = form({ ...FAKE_TEMPLATES[0], status: "REJECTED" });
    expect(html).not.toMatch(disabledSelect);
    expect(textOf(html)).not.toContain("once every 24 hours");
  });

  it("shows the message as the business will read it", () => {
    const html = form({
      ...FAKE_TEMPLATES[0],
      content: {
        header: "",
        body: "Hola {{1}}, soy Zoe.",
        footer: "",
        example: "La Espiga",
      },
      buttons: [{ type: "QUICK_REPLY", text: "Dale" }],
    });
    expect(textOf(html)).toContain("Hola La Espiga, soy Zoe.");
    expect(textOf(html)).toContain("Its buttons are kept as they are: Dale.");
  });
});

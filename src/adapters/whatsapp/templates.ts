/**
 * The message templates of the Graph API:
 * GET and POST /{WhatsApp Business Account id}/message_templates, and
 * POST /{template id} to edit one.
 * It needs the whatsapp_business_management permission; sending does not.
 */
import { BASE_URL, TIMEOUT_MS } from "@/src/adapters/whatsapp/client";
import type { TemplateContent } from "@/src/domain/template";
import {
  TemplateListError,
  TemplateWriteError,
  type MessageTemplate,
  type TemplateButton,
  type TemplateCatalog,
} from "@/src/ports/templates";

const FIELDS = "name,language,status,category,parameter_format,components";
const PAGE_SIZE = 100;
/** A thousand templates: far more than an account is used with here. */
const MAX_PAGES = 10;
const BAD_TOKEN = 190;
// Unknown object, no permission: what a token without access gets.
const NO_ACCESS = new Set([3, 10, 100, 200, 294]);
/** Buttons that send without a value of their own. */
const PLAIN_BUTTONS = new Set(["QUICK_REPLY", "PHONE_NUMBER", "URL"]);

interface ApiButton {
  type?: string;
  url?: string;
}

interface ApiComponent {
  type?: string;
  format?: string;
  text?: string;
  buttons?: ApiButton[];
  example?: { body_text?: string[][] };
}

interface ApiTemplate {
  id?: string;
  name?: string;
  language?: string;
  status?: string;
  category?: string;
  parameter_format?: string;
  components?: ApiComponent[];
}

interface ApiPage {
  data?: ApiTemplate[];
  paging?: { cursors?: { after?: string }; next?: string };
  error?: { code?: number };
}

const parametersIn = (text: string) =>
  new Set([...text.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)].map((m) => m[1]));

function componentProblem({
  type,
  format,
  text,
  buttons,
}: ApiComponent): string | null {
  if (type === "BODY" || type === "FOOTER") return null;
  if (type === "HEADER") {
    if (format && format !== "TEXT") {
      return "Its header needs media or a location.";
    }
    return parametersIn(text ?? "").size > 0
      ? "Its header has a parameter."
      : null;
  }
  if (type === "BUTTONS") {
    const needsMore = (buttons ?? []).some(
      (button) =>
        !PLAIN_BUTTONS.has(button.type ?? "") || button.url?.includes("{{"),
    );
    return needsMore ? "Its buttons need more than the business name." : null;
  }
  return "It has parts this app cannot send.";
}

/** Why a send with only the business name would not work. */
function problemOf(template: ApiTemplate): string | null {
  const components = template.components ?? [];
  if (template.category === "AUTHENTICATION") {
    return "Authentication templates cannot be used.";
  }
  const body = components.find((c) => c.type === "BODY")?.text ?? "";
  const parameters = parametersIn(body);
  if (
    template.parameter_format === "NAMED" ||
    parameters.size !== 1 ||
    !parameters.has("1")
  ) {
    return "Its body needs exactly one positional parameter, {{1}}.";
  }
  return components.map(componentProblem).find(Boolean) ?? null;
}

const ELSEWHERE = "edit it in WhatsApp Manager.";

/** What the panel could not write back, or null when it can write all of it. */
function editBlockerOf(template: ApiTemplate): string | null {
  if (template.category === "AUTHENTICATION") {
    return `Authentication templates have their own format: ${ELSEWHERE}`;
  }
  if (template.parameter_format === "NAMED") {
    return `It uses named variables: ${ELSEWHERE}`;
  }
  for (const { type, format, text } of template.components ?? []) {
    if (type === "HEADER") {
      if ((format && format !== "TEXT") || parametersIn(text ?? "").size > 0) {
        return `Its header has media or a variable: ${ELSEWHERE}`;
      }
    } else if (type !== "BODY" && type !== "FOOTER" && type !== "BUTTONS") {
      return `It has parts this panel cannot write: ${ELSEWHERE}`;
    }
  }
  return null;
}

function toTemplate(template: ApiTemplate): MessageTemplate {
  const component = (type: string) =>
    template.components?.find((c) => c.type === type);
  const part = (type: string) => component(type)?.text;
  return {
    id: template.id ?? "",
    name: template.name ?? "",
    language: template.language ?? "",
    status: template.status ?? "",
    category: template.category ?? "",
    text: [part("HEADER"), part("BODY"), part("FOOTER")]
      .filter(Boolean)
      .join("\n\n"),
    problem: problemOf(template),
    content: {
      header: part("HEADER") ?? "",
      body: part("BODY") ?? "",
      footer: part("FOOTER") ?? "",
      example: component("BODY")?.example?.body_text?.[0]?.[0] ?? "",
    },
    buttons: (component("BUTTONS")?.buttons ?? []) as TemplateButton[],
    editBlocker: editBlockerOf(template),
  };
}

function componentsOf(
  { header, body, footer, example }: TemplateContent,
  buttons: TemplateButton[] = [],
) {
  return [
    header && { type: "HEADER", format: "TEXT", text: header },
    { type: "BODY", text: body, example: { body_text: [[example]] } },
    footer && { type: "FOOTER", text: footer },
    buttons.length > 0 && { type: "BUTTONS", buttons },
  ].filter(Boolean);
}

interface ApiError {
  code?: number;
  message?: string;
  error_user_title?: string;
  error_user_msg?: string;
}

/** Meta words some errors for the person: those come first. */
function refusal(status: number, error: ApiError | undefined): string {
  if (error?.code === BAD_TOKEN) {
    return "Meta refused the token. Check WHATSAPP_TOKEN.";
  }
  const said = [error?.error_user_title, error?.error_user_msg]
    .filter(Boolean)
    .join(": ");
  return `Meta refused the template. ${said || error?.message || `Status ${status}.`}`;
}

function explain(status: number, code: number | undefined): string {
  if (code === BAD_TOKEN) {
    return "Meta refused the token. Check WHATSAPP_TOKEN.";
  }
  if (status === 401 || status === 403 || NO_ACCESS.has(code ?? -1)) {
    return "Meta refused the template list. Check that WHATSAPP_BUSINESS_ACCOUNT_ID is the id of the WhatsApp Business Account and that the token has the whatsapp_business_management permission.";
  }
  return `Meta did not return the template list (status ${status}). Try again in a while.`;
}

export function createWhatsAppTemplates(
  config: { token: string; businessAccountId: string },
  fetchFn: typeof fetch = fetch,
): TemplateCatalog {
  const endpoint = `${BASE_URL}/${encodeURIComponent(config.businessAccountId)}/message_templates`;

  async function page(after: string | undefined): Promise<ApiPage> {
    const query = new URLSearchParams({
      fields: FIELDS,
      limit: String(PAGE_SIZE),
      ...(after ? { after } : {}),
    });
    let response: Response;
    let data: ApiPage;
    try {
      response = await fetchFn(`${endpoint}?${query}`, {
        headers: { Authorization: `Bearer ${config.token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      data = await response.json().catch(() => ({}));
    } catch (error) {
      console.warn("Could not reach Meta for the templates", error);
      throw new TemplateListError(
        "Meta did not answer the template list. Try again in a while.",
      );
    }
    if (!response.ok || !Array.isArray(data.data)) {
      console.warn("Meta refused the template list", response.status, data.error);
      throw new TemplateListError(explain(response.status, data.error?.code));
    }
    return data;
  }

  async function write(url: string, body: object) {
    let response: Response;
    let data: { status?: string; error?: ApiError };
    try {
      response = await fetchFn(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      data = await response.json().catch(() => ({}));
    } catch (error) {
      console.warn("Could not reach Meta to save a template", error);
      throw new TemplateWriteError(
        "Meta did not answer, so it is not known whether the template was saved. Refresh the list before trying again.",
      );
    }
    if (!response.ok) {
      console.warn("Meta refused a template", response.status, data.error);
      throw new TemplateWriteError(refusal(response.status, data.error));
    }
    return data;
  }

  return {
    async create({ name, language, category, ...content }) {
      const { status } = await write(endpoint, {
        name,
        language,
        category,
        parameter_format: "POSITIONAL",
        components: componentsOf(content),
      });
      return { status: status ?? "PENDING" };
    },

    async edit(id, { category, content, buttons }) {
      await write(`${BASE_URL}/${encodeURIComponent(id)}`, {
        ...(category ? { category } : {}),
        components: componentsOf(content, buttons),
      });
    },

    async list() {
      const templates: MessageTemplate[] = [];
      let after: string | undefined;
      for (let pages = 0; pages < MAX_PAGES; pages += 1) {
        const { data = [], paging } = await page(after);
        templates.push(...data.map(toTemplate));
        // Only the cursor is used: the token is never sent to a given URL.
        after = paging?.next ? paging.cursors?.after : undefined;
        if (!after) break;
      }
      return templates;
    },
  };
}

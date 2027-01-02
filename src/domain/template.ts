/**
 * What a message template needs so this app can send it: the only value sent
 * with one is the business name, as {{1}} in the body. Plus the limits Meta
 * sets on creating and editing them.
 */

export const TEMPLATE_CATEGORIES = ["MARKETING", "UTILITY"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

/** What the account's templates made here start with. */
const PREFIX = "impulza";

/** A template's name as the panel shows it. The name itself is the identifier. */
export function templateLabel(name: string): string {
  const words = name.split("_").filter(Boolean);
  if (words[0] === PREFIX && words.length > 1) words.shift();
  const label = words.join(" ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * The name sent to Meta for one typed in plain words, which allows lowercase
 * letters, digits and underscores only. Empty when no word is left.
 */
export function templateName(typed: string): string {
  const words = typed
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  // Typed anyway, it is not written twice.
  while (words[0] === PREFIX) words.shift();
  return words.length > 0 ? [PREFIX, ...words].join("_") : "";
}

/** The languages a new template can be written in, by Meta's codes. */
export const TEMPLATE_LANGUAGES = [
  "es_AR",
  "es_MX",
  "es_ES",
  "es",
  "en_US",
  "en_GB",
  "en",
  "pt_BR",
  "pt_PT",
] as const;

/** A language code as the panel shows it, such as "Español AR" for es_AR. */
export function languageLabel(code: string): string {
  const [language, ...region] = code.split("_");
  try {
    const names = new Intl.DisplayNames([language], { type: "language" });
    // Each language by its own name, which it may write in lowercase.
    const own = names.of(language) ?? language;
    return [own.charAt(0).toUpperCase() + own.slice(1), ...region].join(" ");
  } catch {
    // Not a code at all.
    return code;
  }
}

export const TEMPLATE_LIMITS = {
  name: 512,
  header: 60,
  body: 1024,
  footer: 60,
  example: 100,
} as const;

/** The parts the panel writes. An empty header or footer means none. */
export interface TemplateContent {
  header: string;
  body: string;
  footer: string;
  /** A business name for Meta's reviewers to see in place of {{1}}. */
  example: string;
}

export interface TemplateDraft extends TemplateContent {
  name: string;
  language: string;
  category: TemplateCategory;
}

const VARIABLE = /\{\{\s*([^{}]*?)\s*\}\}/g;
const variablesIn = (text: string) =>
  [...text.matchAll(VARIABLE)].map((match) => match[1]);

/** For a header or a footer: one short line with no variable. */
function lineProblem(part: "header" | "footer", text: string): string | null {
  if (text.length > TEMPLATE_LIMITS[part]) {
    return `The ${part} can have at most ${TEMPLATE_LIMITS[part]} characters.`;
  }
  if (text.includes("\n")) return `The ${part} must be one line.`;
  if (variablesIn(text).length > 0) {
    return `The ${part} cannot have variables: only the body can.`;
  }
  return null;
}

function bodyProblem(body: string): string | null {
  const text = body.trim();
  if (!text) return "Write the body of the message.";
  if (text.length > TEMPLATE_LIMITS.body) {
    return `The body can have at most ${TEMPLATE_LIMITS.body} characters.`;
  }
  const variables = variablesIn(text);
  if (variables.some((variable) => variable !== "1")) {
    return "The only variable can be {{1}}, the business name.";
  }
  if (variables.length !== 1) {
    return "The body needs {{1}} exactly once, where the business name goes.";
  }
  if (/^\{\{\s*1\s*\}\}|\{\{\s*1\s*\}\}$/.test(text)) {
    return "Meta does not allow {{1}} at the start or end of the body.";
  }
  return null;
}

function exampleProblem(example: string): string | null {
  const text = example.trim();
  if (!text) return "Give an example business name: Meta asks for one.";
  if (text.includes("\n") || text.length > TEMPLATE_LIMITS.example) {
    return `The example must be one line of at most ${TEMPLATE_LIMITS.example} characters.`;
  }
  return null;
}

function nameProblem(name: string): string | null {
  if (!name) return "Give the template a name.";
  if (!/^[a-z0-9_]+$/.test(name)) {
    return "The name can only have lowercase letters, numbers and underscores.";
  }
  if (name.length > TEMPLATE_LIMITS.name) {
    return `The name can have at most ${TEMPLATE_LIMITS.name} characters.`;
  }
  return null;
}

const said = (problems: Array<string | null>) =>
  problems.filter((problem) => problem !== null);

/** What is wrong with the parts an edit replaces. */
export function contentProblems(content: TemplateContent): string[] {
  return said([
    lineProblem("header", content.header.trim()),
    bodyProblem(content.body),
    lineProblem("footer", content.footer.trim()),
    exampleProblem(content.example),
  ]);
}

/** Everything that would keep a draft from being created, or sent later. */
export function draftProblems(draft: TemplateDraft): string[] {
  return [
    ...said([
      nameProblem(draft.name),
      /^[a-z]{2,3}(_[A-Z]{2})?$/.test(draft.language)
        ? null
        : "Use a language code such as es_AR or en_US.",
    ]),
    ...contentProblems(draft),
  ];
}

/** The parts as they are sent: with no space around them. */
export function trimmedContent({
  header,
  body,
  footer,
  example,
}: TemplateContent): TemplateContent {
  return {
    header: header.trim(),
    body: body.trim(),
    footer: footer.trim(),
    example: example.trim(),
  };
}

const EDITABLE = new Set(["APPROVED", "REJECTED", "PAUSED"]);

/** Why a template cannot be edited here, or null when it can. */
export function editProblem(
  template: {
    status: string;
    category: string;
    /** What in it the panel cannot write back. */
    editBlocker: string | null;
  },
  /** The category it would be saved with. */
  category?: string,
): string | null {
  if (!EDITABLE.has(template.status)) {
    return "Meta only lets you edit approved, rejected or paused templates.";
  }
  if (template.editBlocker) return template.editBlocker;
  if (
    category &&
    template.status === "APPROVED" &&
    category !== template.category
  ) {
    return "Meta does not allow changing the category of an approved template.";
  }
  return null;
}

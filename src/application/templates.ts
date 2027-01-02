/**
 * Which template each kind of message is sent with. In order: the one chosen
 * in Settings, then, for the first message, WHATSAPP_TEMPLATE_NAME, then
 * Impulza's own.
 */
import { DEFAULT_TEMPLATES } from "@/src/domain/messages";
import {
  contentProblems,
  draftProblems,
  editProblem,
  languageLabel,
  templateLabel,
  trimmedContent,
  type TemplateCategory,
  type TemplateContent,
  type TemplateDraft,
} from "@/src/domain/template";
import type {
  Settings,
  TemplatePurpose,
  TemplateRef,
} from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import { NotConfiguredError } from "@/src/ports/errors";
import type { Store } from "@/src/ports/store";
import {
  TemplateListError,
  type MessageTemplate,
  type TemplateCatalog,
} from "@/src/ports/templates";

const TEN_MINUTES = 10 * 60_000;
const PURPOSES: TemplatePurpose[] = ["FIRST", "FOLLOW_UP", "RESUME"];

export type TemplateSource = "SETTINGS" | "ENV" | "DEFAULT";

export interface TemplateEnv {
  whatsappTemplateName?: string;
  whatsappTemplateLanguage?: string;
}

interface Picked extends TemplateRef {
  /** Null when nothing here knows what the template says. */
  text: string | null;
  source: TemplateSource;
}

/** What is sent when nothing is chosen in Settings. */
function fallbackTemplate(env: TemplateEnv, purpose: TemplatePurpose): Picked {
  const standard = DEFAULT_TEMPLATES[purpose];
  // The variables are about the first message only.
  const own = purpose === "FIRST" ? env : {};
  const name = own.whatsappTemplateName ?? standard.name;
  const language = own.whatsappTemplateLanguage ?? standard.language;
  const known = name === standard.name && language === standard.language;
  return {
    name,
    language,
    text: known ? standard.text : null,
    source: own.whatsappTemplateName ? "ENV" : "DEFAULT",
  };
}

function pickTemplate(
  settings: Settings,
  env: TemplateEnv,
  purpose: TemplatePurpose,
): Picked {
  const chosen = settings.templates[purpose];
  return chosen
    ? { ...chosen, source: "SETTINGS" }
    : fallbackTemplate(env, purpose);
}

const same = (ref: TemplateRef) => (other: TemplateRef) =>
  other.name === ref.name && other.language === ref.language;

export interface Templates {
  /**
   * The template to send and its text, as Meta has it now when the list can be
   * read, so the history shows what the client got.
   */
  forSending(
    settings: Settings,
    purpose: TemplatePurpose,
  ): Promise<TemplateRef & { text: string }>;
  /** What the panel shows: it never fails for want of the list. */
  overview(settings: Settings): Promise<TemplateOverview>;
  /** Fresh from Meta. Throws when it does not give it. */
  list(): Promise<MessageTemplate[]>;
  /** Sends a new one to Meta for review. Returns the status it starts with. */
  create(draft: TemplateDraft): Promise<{ status: string }>;
  /** Replaces the content of one on the account, where Meta allows it. */
  edit(id: string, changes: TemplateEdit): Promise<void>;
}

export interface TemplateEdit extends TemplateContent {
  category: TemplateCategory;
}

/** A template this app or Meta's rules do not allow. For the panel. */
export class TemplateRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateRuleError";
  }
}

function refuse(problems: string[]): void {
  if (problems.length > 0) throw new TemplateRuleError(problems.join(" "));
}

export interface TemplateOverview {
  current: Array<{
    purpose: TemplatePurpose;
    name: string;
    language: string;
    source: TemplateSource;
    /** Null when the list could not be read or does not have it. */
    status: string | null;
    text: string | null;
    fallback: TemplateRef & { source: TemplateSource };
  }>;
  available: MessageTemplate[] | null;
  error: string | null;
}

function explain(error: unknown): string {
  if (error instanceof TemplateListError) return error.message;
  if (error instanceof NotConfiguredError) {
    return "WhatsApp is not set up in this deployment, so the account's templates cannot be listed.";
  }
  console.warn("Could not list the templates", error);
  return "The templates could not be listed. Try again in a while.";
}

export function createTemplates({
  catalog,
  clock,
  env = {},
}: {
  catalog?: TemplateCatalog;
  clock: Clock;
  env?: TemplateEnv;
}): Templates {
  let cache: { list: MessageTemplate[] | null; until: number } | null = null;

  const remember = (list: MessageTemplate[] | null) => {
    cache = { list, until: clock.now().getTime() + TEN_MINUTES };
    return list;
  };

  const list = async () => {
    if (!catalog) throw new NotConfiguredError("Template list");
    const templates = await catalog.list();
    remember(templates);
    return templates;
  };

  /** For a send: a list that fails is not asked again for a while. */
  async function recent(): Promise<MessageTemplate[] | null> {
    if (cache && cache.until > clock.now().getTime()) return cache.list;
    try {
      return await list();
    } catch (error) {
      // Sending works without the list.
      if (catalog && !(error instanceof NotConfiguredError)) {
        console.warn("Could not list the templates", error);
      }
      return remember(null);
    }
  }

  const connected = () => {
    if (!catalog) throw new NotConfiguredError("Template list");
    return catalog;
  };

  return {
    list,

    async create(draft) {
      const clean = { ...draft, ...trimmedContent(draft) };
      refuse(draftProblems(clean));
      try {
        return await connected().create(clean);
      } finally {
        // Even a failed one may have reached Meta.
        cache = null;
      }
    },

    async edit(id, changes) {
      const template = (await list()).find((other) => other.id === id);
      if (!template) {
        throw new TemplateRuleError("That template is not on the account.");
      }
      const blocked = editProblem(template, changes.category);
      if (blocked) throw new TemplateRuleError(blocked);
      const content = trimmedContent(changes);
      refuse(contentProblems(content));
      try {
        await connected().edit(id, {
          category:
            changes.category === template.category ? null : changes.category,
          content,
          buttons: template.buttons,
        });
      } finally {
        cache = null;
      }
    },

    async forSending(settings, purpose) {
      const { name, language, text } = pickTemplate(settings, env, purpose);
      const live = (await recent())?.find(same({ name, language }));
      return {
        name,
        language,
        text:
          live?.text ??
          text ??
          `[Template "${templateLabel(name)}" (${languageLabel(language)}): its text could not be read]`,
      };
    },

    async overview(settings) {
      let available: MessageTemplate[] | null = null;
      let error: string | null = null;
      try {
        available = await list();
      } catch (failure) {
        error = explain(failure);
      }
      const current = PURPOSES.map((purpose) => {
        const picked = pickTemplate(settings, env, purpose);
        const live = available?.find(same(picked));
        const { name, language, source } = fallbackTemplate(env, purpose);
        return {
          purpose,
          ...picked,
          status: live?.status ?? null,
          text: live?.text ?? picked.text,
          fallback: { name, language, source },
        };
      });
      return { current, available, error };
    },
  };
}

/** A choice the owner cannot make. Its message is for the panel. */
export class TemplateChoiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateChoiceError";
  }
}

/** Null goes back to the default. */
export async function chooseTemplate(
  deps: { store: Store; templates: Templates },
  purpose: TemplatePurpose,
  ref: TemplateRef | null,
): Promise<void> {
  const chosen = { ...(await deps.store.getSettings()).templates };
  if (!ref) {
    delete chosen[purpose];
  } else {
    const template = (await deps.templates.list()).find(same(ref));
    if (!template) {
      throw new TemplateChoiceError("That template is not on the account.");
    }
    if (template.status !== "APPROVED") {
      throw new TemplateChoiceError("Only approved templates can be chosen.");
    }
    if (template.problem) throw new TemplateChoiceError(template.problem);
    const { name, language, text } = template;
    chosen[purpose] = { name, language, text };
  }
  await deps.store.updateSettings({ templates: chosen });
}

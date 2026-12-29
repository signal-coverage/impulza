/** The message templates of the WhatsApp account. */
import type {
  TemplateCategory,
  TemplateContent,
  TemplateDraft,
} from "@/src/domain/template";
import type { TemplateRef } from "@/src/domain/types";

/** A button as Meta describes it: only ever written back as it was read. */
export type TemplateButton = Record<string, unknown>;

export interface MessageTemplate extends TemplateRef {
  /** Meta's id, which editing goes by. */
  id: string;
  /** As Meta names it: only APPROVED ones can be sent. */
  status: string;
  category: string;
  /** Header, body and footer, with {{1}} where the business name goes. */
  text: string;
  /** Why the business name alone cannot fill it; null when it can. */
  problem: string | null;
  content: TemplateContent;
  buttons: TemplateButton[];
  /** What in it cannot be written back here; null when all of it can. */
  editBlocker: string | null;
}

export interface TemplateChanges {
  /** Null keeps the one it has. */
  category: TemplateCategory | null;
  /** Meta replaces every component: what is not here is removed. */
  content: TemplateContent;
  buttons: TemplateButton[];
}

export interface TemplateCatalog {
  /** Throws TemplateListError when Meta does not give the list. */
  list(): Promise<MessageTemplate[]>;
  /** Throws TemplateWriteError when Meta does not take it. */
  create(draft: TemplateDraft): Promise<{ status: string }>;
  /** Throws TemplateWriteError when Meta does not take it. */
  edit(id: string, changes: TemplateChanges): Promise<void>;
}

/** Its message is for the owner of the panel. */
export class TemplateListError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateListError";
  }
}

/** A template that was not saved. Its message is for the owner of the panel. */
export class TemplateWriteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateWriteError";
  }
}

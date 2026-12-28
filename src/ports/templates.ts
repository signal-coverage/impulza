/** The message templates of the WhatsApp account. */
import type { TemplateRef } from "@/src/domain/types";

export interface MessageTemplate extends TemplateRef {
  /** As Meta names it: only APPROVED ones can be sent. */
  status: string;
  category: string;
  /** Header, body and footer, with {{1}} where the business name goes. */
  text: string;
  /** Why the business name alone cannot fill it; null when it can. */
  problem: string | null;
}

export interface TemplateCatalog {
  /** Throws TemplateListError when Meta does not give the list. */
  list(): Promise<MessageTemplate[]>;
}

/** Its message is for the owner of the panel. */
export class TemplateListError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TemplateListError";
  }
}

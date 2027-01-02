import type { ReplyStyle } from "@/src/domain/replyStyle";
import type { Business, Message, SiteData } from "@/src/domain/types";

/** Everything the sales agent can do. No tool changes prices or order status. */
export interface AgentTools {
  saveBusinessData(
    /** The zone is kept only for a client who wrote first. */
    patch: Partial<SiteData> & { zone?: string },
  ): Promise<string>;
  renderPreview(): Promise<string>;
  createPaymentLink(): Promise<string>;
  markOptOut(): Promise<string>;
  handoff(reason: string): Promise<string>;
  /** An additional service was asked for: we answer it in our own words. */
  quoteService(): Promise<string>;
}

export type Intent = "OPT_OUT" | "HUMAN" | "OFF_TOPIC" | "OTHER";

export interface ReplyInput {
  business: Business;
  /** Oldest first; the messages still to be answered come last. */
  history: Message[];
  priceArs: number | null;
  /** Problems the audit found in the client's current website. */
  findings: string[];
  /** We never messaged them: they started the chat. */
  clientWroteFirst: boolean;
  style: ReplyStyle;
  tools: AgentTools;
}

/**
 * Both methods throw when they have no trustworthy answer: a TransientAiError
 * when asking again later may give one.
 */
export interface SalesAi {
  classify(text: string): Promise<Intent>;
  reply(input: ReplyInput): Promise<string>;
}

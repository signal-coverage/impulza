import type { Business, Message, SiteData } from "@/src/domain/types";

/** Everything the sales agent can do. No tool changes prices or order status. */
export interface AgentTools {
  saveBusinessData(patch: Partial<SiteData>): Promise<string>;
  renderPreview(): Promise<string>;
  createPaymentLink(): Promise<string>;
  markOptOut(): Promise<string>;
  handoff(reason: string): Promise<string>;
}

export type Intent = "OPT_OUT" | "HUMAN" | "OFF_TOPIC" | "OTHER";

export interface ReplyInput {
  business: Business;
  /** Oldest first; the messages still to be answered come last. */
  history: Message[];
  priceArs: number | null;
  /** Problems the audit found in the client's current website. */
  findings: string[];
  tools: AgentTools;
}

/** Both methods throw when they have no trustworthy answer. */
export interface SalesAi {
  classify(text: string): Promise<Intent>;
  reply(input: ReplyInput): Promise<string>;
}

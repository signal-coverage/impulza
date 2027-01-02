/** How talkative Zoe is. It changes her tone only, never what she may say. */
export const REPLY_STYLES = ["direct", "balanced", "chatty"] as const;

export type ReplyStyle = (typeof REPLY_STYLES)[number];

export const DEFAULT_REPLY_STYLE: ReplyStyle = "balanced";

/** The one chosen. A stored name this code does not know counts as none. */
export const replyStyleOf = (chosen: unknown): ReplyStyle =>
  REPLY_STYLES.find((style) => style === chosen) ?? DEFAULT_REPLY_STYLE;

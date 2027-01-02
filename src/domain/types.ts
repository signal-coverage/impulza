import type { AiProvider } from "@/src/domain/aiProvider";
import type { DesignId } from "@/src/domain/design";
import type { ReplyStyle } from "@/src/domain/replyStyle";

export type BusinessState =
  | "NEW"
  | "CONTACTED"
  | "UNREACHABLE"
  | "REPLIED"
  | "PREVIEW_SENT"
  | "PAID"
  | "DELIVERED"
  | "LOST"
  | "OPTED_OUT";

export type Offer = "LANDING" | "REDESIGN";

export interface SiteData {
  name: string;
  tagline: string;
  description: string;
  services: string[];
  hours: string;
  address: string;
  whatsapp: string;
  photos: string[];
  category: string;
  /**
   * Of a preview only: the look it was made with, which it keeps. Absent on
   * previews made before there was a choice: those are CLASSIC.
   */
  design?: DesignId;
}

export interface Business {
  id: string;
  placeId: string;
  state: BusinessState;
  offer: Offer;
  category: string;
  zone: string;
  phone: string | null;
  siteData: Partial<SiteData> | null;
  handoff: boolean;
  contactedAt: Date | null;
  createdAt: Date;
  /** The owner's choice for the next preview. Absent: picked automatically. */
  design?: DesignId;
  /** The address the client gave for the payment. */
  payerEmail?: string;
}

export interface Audit {
  businessId: string;
  score: number;
  findings: string[];
  createdAt: Date;
}

export type MessageDirection = "IN" | "OUT";
export type MessageAuthor = "CLIENT" | "AGENT" | "OWNER" | "SYSTEM";
export type MessageKind = "TEMPLATE" | "TEXT" | "IMAGE";
export type MessageStatus =
  "SENDING" | "SENT" | "FAILED" | "RECEIVED" | "HANDLED";
/** What an approved template is used for. */
export type TemplatePurpose = "FIRST" | "FOLLOW_UP" | "RESUME";

/** How Meta knows a template. */
export interface TemplateRef {
  name: string;
  language: string;
}

export interface TemplateChoice extends TemplateRef {
  /** Its text, with {{1}} where the business name goes. */
  text: string;
}

export interface Message {
  id: string;
  businessId: string;
  direction: MessageDirection;
  author: MessageAuthor;
  kind: MessageKind;
  body: string;
  externalId: string | null;
  status: MessageStatus;
  createdAt: Date;
  /** WhatsApp media id of an inbound image, to download it later. */
  mediaId?: string;
  /** Of a template. Absent on first messages sent before there were others. */
  purpose?: TemplatePurpose;
  /** It went to, or came from, the test recipient, not the business. */
  test?: true;
}

export interface Preview {
  token: string;
  businessId: string;
  data: SiteData;
  createdAt: Date;
  expiresAt: Date;
}

export type OrderStatus = "PENDING" | "PAID" | "DELIVERED";

export type ReversalKind = "PARTIAL_REFUND" | "REFUNDED" | "CHARGED_BACK";

/** Money that went back to the client. */
export interface Reversal {
  kind: ReversalKind;
  /** Of the order's amount, how much went back. */
  amountArs: number;
  /** When we learned of it. */
  at: Date;
}

export interface Order {
  id: string;
  businessId: string;
  amountArs: number;
  status: OrderStatus;
  /**
   * The Mercado Pago order of the current payment link. The name is older than
   * the Orders API; renaming it means changing the database.
   */
  preferenceId: string | null;
  /** The Mercado Pago order that paid. */
  paymentId: string | null;
  paymentUrl: string | null;
  downloadToken: string;
  createdAt: Date;
  /** Apart from `status`, so a late payment notification cannot erase it. */
  reversal?: Reversal;
}

export interface OptOut {
  phone: string;
  createdAt: Date;
}

export interface SearchTarget {
  id: string;
  category: string;
  /** The owner's words for it, also kept on the businesses found. */
  zone: string;
  active: boolean;
  lastRunAt: Date | null;
  /** The Google place the search is limited to. Null is free text. */
  zonePlaceId: string | null;
  /** Strict distance from that place. Null is the place itself. */
  radiusKm: number | null;
}

export interface Settings {
  paused: boolean;
  dailyCap: number;
  testRecipient: string | null;
  priceLandingArs: number | null;
  priceRedesignArs: number | null;
  /** Whether the daily run writes again to those who never replied. */
  followUpEnabled: boolean;
  /** The templates chosen in the panel; the others are the default ones. */
  templates: Partial<Record<TemplatePurpose, TemplateChoice>>;
  /** Who writes Zoe's replies, with the key typed for them. */
  aiProvider: AiProvider;
  /** The owner's words for a service quoted apart. Null is our own text. */
  quoteMessage: string | null;
  replyStyle: ReplyStyle;
}

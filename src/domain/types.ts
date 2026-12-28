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
  | "SENDING"
  | "SENT"
  | "FAILED"
  | "RECEIVED"
  | "HANDLED";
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
  /** It went to the test recipient, not to the business. */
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
}

export interface OptOut {
  phone: string;
  createdAt: Date;
}

export interface SearchTarget {
  id: string;
  category: string;
  zone: string;
  active: boolean;
  lastRunAt: Date | null;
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
}

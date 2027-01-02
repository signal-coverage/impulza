import type {
  Audit,
  Business,
  BusinessState,
  Message,
  MessageDirection,
  MessageKind,
  OptOut,
  Order,
  OrderStatus,
  Preview,
  Reversal,
  SearchTarget,
  Settings,
} from "@/src/domain/types";
import { DEFAULT_AI_PROVIDER } from "@/src/domain/aiProvider";
import type { DesignId } from "@/src/domain/design";
import { DEFAULT_REPLY_STYLE } from "@/src/domain/replyStyle";

export type NewBusiness = Omit<Business, "id">;
export type BusinessPatch = Partial<
  Pick<
    Business,
    | "state"
    | "offer"
    | "category"
    | "zone"
    | "phone"
    | "siteData"
    | "handoff"
    | "contactedAt"
  >
> & {
  /** Null forgets them. */
  design?: DesignId | null;
  payerEmail?: string | null;
};
export type NewMessage = Omit<Message, "id">;
export type MessagePatch = Partial<Pick<Message, "status" | "externalId">>;
export interface MessageFilter {
  businessId?: string;
  direction?: MessageDirection;
  kind?: MessageKind;
  /** Inclusive lower bound of createdAt. */
  since?: Date;
}
export type NewOrder = Omit<Order, "id" | "reversal">;
export type OrderPatch = Partial<
  Pick<Order, "status" | "preferenceId" | "paymentUrl">
>;
export type TargetPatch = Partial<Pick<SearchTarget, "active" | "lastRunAt">>;

/** Persistence. Lists are ordered by createdAt, oldest first. */
export interface Store {
  /** Returns null when the placeId already exists. */
  insertBusiness(input: NewBusiness): Promise<Business | null>;
  getBusiness(id: string): Promise<Business | null>;
  findBusinessByPlaceId(placeId: string): Promise<Business | null>;
  findBusinessByPhone(phone: string): Promise<Business | null>;
  listBusinesses(filter?: { state?: BusinessState }): Promise<Business[]>;
  updateBusiness(id: string, patch: BusinessPatch): Promise<Business>;
  /**
   * Forgets what is known about a business: its messages, audits, previews,
   * orders that never got a payment link, and the links of the others. Orders
   * that were paid, or still can be, stay. Safe to repeat.
   */
  eraseBusinessData(id: string): Promise<void>;
  /**
   * Takes a business out of every lookup, list and update, keeping only its
   * placeId taken so a search cannot bring it back. Safe to repeat.
   */
  removeBusiness(id: string): Promise<void>;

  saveAudit(audit: Audit): Promise<void>;
  /** The latest audit of the business. */
  getAudit(businessId: string): Promise<Audit | null>;

  /** Returns null when the externalId already exists. */
  insertMessage(input: NewMessage): Promise<Message | null>;
  getMessage(id: string): Promise<Message | null>;
  findMessageByExternalId(externalId: string): Promise<Message | null>;
  listMessages(filter?: MessageFilter): Promise<Message[]>;
  updateMessage(id: string, patch: MessagePatch): Promise<Message>;

  insertPreview(preview: Preview): Promise<void>;
  getPreview(token: string): Promise<Preview | null>;
  listPreviews(businessId: string): Promise<Preview[]>;

  insertOrder(input: NewOrder): Promise<Order>;
  getOrder(id: string): Promise<Order | null>;
  findOrderByDownloadToken(downloadToken: string): Promise<Order | null>;
  findOrderByPaymentId(paymentId: string): Promise<Order | null>;
  listOrders(filter?: {
    businessId?: string;
    status?: OrderStatus;
  }): Promise<Order[]>;
  updateOrder(id: string, patch: OrderPatch): Promise<Order>;
  /**
   * Atomically moves a PENDING order to PAID. Returns null when the order is
   * not pending or the payment was already applied to an order.
   */
  markOrderPaid(id: string, paymentId: string): Promise<Order | null>;
  /**
   * Atomically records money going back, without touching the status. Returns
   * null when the order does not exist or the report is not news.
   */
  recordReversal(id: string, reversal: Reversal): Promise<Order | null>;

  addOptOut(optOut: OptOut): Promise<void>;
  isOptedOut(phone: string): Promise<boolean>;

  insertTarget(input: {
    category: string;
    zone: string;
    zonePlaceId?: string | null;
    radiusKm?: number | null;
  }): Promise<SearchTarget>;
  getTarget(id: string): Promise<SearchTarget | null>;
  listTargets(): Promise<SearchTarget[]>;
  updateTarget(id: string, patch: TargetPatch): Promise<SearchTarget>;
  removeTarget(id: string): Promise<void>;

  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
}

export const DEFAULT_SETTINGS: Settings = {
  paused: true,
  dailyCap: 10,
  testRecipient: null,
  priceLandingArs: null,
  priceRedesignArs: null,
  followUpEnabled: false,
  templates: {},
  aiProvider: DEFAULT_AI_PROVIDER,
  quoteMessage: null,
  replyStyle: DEFAULT_REPLY_STYLE,
};

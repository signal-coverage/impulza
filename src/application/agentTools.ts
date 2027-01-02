/** The only actions the sales agent has. */
import { advanceBusiness } from "@/src/application/advanceBusiness";
import { createOrder, NoPriceError } from "@/src/application/createOrder";
import { createPreview } from "@/src/application/createPreview";
import {
  handOffToOwner,
  type OwnerAlerts,
} from "@/src/application/ownerAlerts";
import { closePending } from "@/src/application/optOut";
import { sendFarewell } from "@/src/application/outbox";
import type { Missing } from "@/src/domain/capability";
import {
  answersNoToEmail,
  emailGiven,
  emailWasAsked,
} from "@/src/domain/payerEmail";
import { priceFor } from "@/src/domain/price";
import type { Business, Settings, SiteData } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { Messenger } from "@/src/ports/messenger";
import type { Payments } from "@/src/ports/payments";
import type { AgentTools } from "@/src/ports/salesAi";
import type { Store } from "@/src/ports/store";
import { isInbound, UNKNOWN_CATEGORY } from "@/src/domain/inbound";

interface Deps {
  store: Store;
  clock: Clock;
  payments: Payments;
  messenger: Messenger;
  env: { production: boolean; appUrl?: string };
  alerts?: OwnerAlerts;
  /** What their missing keys turn off. */
  missing?(settings: Settings): Missing;
}

export interface ToolsResult {
  /** Links made in this turn: they are the only ones a reply may carry. */
  previewUrl: string | null;
  paymentUrl: string | null;
  handedOff: boolean;
  optedOut: boolean;
  /** A tool failed: whatever the model writes next cannot be trusted. */
  failed: boolean;
  /** The reply must be our question for the client's email, and no link. */
  askEmail: boolean;
  /** The reply must be our message about an additional service. */
  askedQuote: boolean;
}

const TEXT_LIMITS = {
  name: 120,
  tagline: 160,
  description: 1200,
  hours: 200,
  address: 200,
  whatsapp: 40,
} as const;
const MAX_SERVICES = 12;

/** Keeps only the fields the client may dictate, trimmed and bounded. */
function cleanPatch(patch: Partial<SiteData>): Partial<SiteData> {
  const clean: Partial<SiteData> = {};
  for (const [key, limit] of Object.entries(TEXT_LIMITS)) {
    const field = key as keyof typeof TEXT_LIMITS;
    const value = patch[field]?.trim().slice(0, limit);
    if (value) clean[field] = value;
  }
  const services = patch.services
    ?.map((service) => service.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, MAX_SERVICES);
  if (services?.length) clean.services = services;
  return clean;
}

const siteDataOf = (business: Business, name: string): SiteData => ({
  tagline: "",
  description: "",
  services: [],
  hours: "",
  address: "",
  photos: [],
  whatsapp: business.phone ?? "",
  ...business.siteData,
  name,
  // The placeholder of a client who has not said it is not site copy.
  category: business.category === UNKNOWN_CATEGORY ? "" : business.category,
});

export function createAgentTools(
  deps: Deps,
  businessId: string,
): { tools: AgentTools; result: () => ToolsResult } {
  const { store, clock } = deps;
  const made: ToolsResult = {
    previewUrl: null,
    paymentUrl: null,
    handedOff: false,
    optedOut: false,
    failed: false,
    askEmail: false,
    askedQuote: false,
  };

  const current = async () => {
    const business = await store.getBusiness(businessId);
    if (!business) throw new Error(`Business ${businessId} not found`);
    return business;
  };

  const hasPrice = async () => {
    const { offer } = await current();
    return priceFor(offer, await store.getSettings()) !== null;
  };

  const handoff = async (reason: string) => {
    console.info("Handoff", businessId, reason);
    await handOffToOwner(deps, businessId);
    made.handedOff = true;
    return "The chat now belongs to the owner. Do not answer.";
  };

  // The model only sees a failure as text, and may tell the client it worked.
  const orFail = async (action: () => Promise<string>) => {
    try {
      return await action();
    } catch (error) {
      console.warn("Agent tool failed", businessId, error);
      made.failed = true;
      return "This failed. Do not answer.";
    }
  };

  const tools: AgentTools = {
    async saveBusinessData(patch) {
      const business = await current();
      // What a search knows is left alone: only a client who wrote first
      // is the source of their own kind of business and zone.
      const category = patch.category?.trim().slice(0, 80);
      const zone = patch.zone?.trim().slice(0, 80);
      await store.updateBusiness(businessId, {
        siteData: { ...business.siteData, ...cleanPatch(patch) },
        ...(isInbound(business) && category ? { category } : {}),
        ...(isInbound(business) && zone ? { zone } : {}),
      });
      return "Saved.";
    },

    async renderPreview() {
      const business = await current();
      const name = business.siteData?.name;
      if (!name) return "Ask the client for the business name first.";
      return orFail(async () => {
        const { url } = await createPreview(
          deps,
          businessId,
          siteDataOf(business, name),
        );
        made.previewUrl = url;
        return `Preview ready. Send this link: ${url}`;
      });
    },

    async createPaymentLink() {
      const previews = await store.listPreviews(businessId);
      if (previews.length === 0) {
        return "There is no preview yet: render the preview first.";
      }
      const orders = await store.listOrders({ businessId });
      if (orders.some((order) => order.status !== "PENDING")) {
        return "The order is already paid: hand off any further request.";
      }
      // Before asking for their email for a link that cannot be made.
      if (deps.missing?.(await store.getSettings()).payments.length) {
        return handoff("payments are not set up");
      }
      // Nothing can be delivered to a number that opted out: the owner decides.
      const { phone } = await current();
      if (phone && (await store.isOptedOut(phone))) {
        return handoff("an opted-out client wants to pay");
      }
      return orFail(async () => {
        // Asked once, before the first link. It never holds the sale back.
        if (!orders.some((order) => order.paymentUrl) && (await hasPrice())) {
          const messages = await store.listMessages({ businessId });
          if (!emailWasAsked(messages)) {
            made.askEmail = true;
            return "Not yet: we are asking the client for their email first, in our own message. Send no link, and call createPaymentLink again after they answer.";
          }
          const payerEmail = emailGiven(messages);
          if (payerEmail) {
            await store.updateBusiness(businessId, { payerEmail });
          }
        }
        try {
          const order = await createOrder(deps, businessId);
          made.paymentUrl = order.paymentUrl;
          return `Payment link ready. Send this link: ${order.paymentUrl}`;
        } catch (error) {
          if (error instanceof NoPriceError) return handoff("no price defined");
          throw error;
        }
      });
    },

    async markOptOut() {
      const messages = await store.listMessages({ businessId });
      const last = messages.findLastIndex((m) => m.direction === "IN");
      if (
        last !== -1 &&
        answersNoToEmail(messages[last].body, messages.slice(0, last))
      ) {
        return "Not opted out: they only declined to give an email. Call createPaymentLink.";
      }
      const { phone } = await current();
      const already = phone ? await store.isOptedOut(phone) : true;
      if (phone) await store.addOptOut({ phone, createdAt: clock.now() });
      await advanceBusiness(store, businessId, "OPTED_OUT");
      await closePending(store, businessId);
      if (!already) await sendFarewell(deps, businessId);
      made.optedOut = true;
      return "Opted out. Do not answer.";
    },

    handoff,

    // The handoff waits until our message has gone out.
    async quoteService() {
      made.askedQuote = true;
      return "We are telling the client it is quoted separately, in our own message, and passing the chat to the owner. Do not answer.";
    },
  };

  return { tools, result: () => ({ ...made }) };
}

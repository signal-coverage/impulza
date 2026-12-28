/** The only actions the sales agent has. */
import { advanceBusiness } from "@/src/application/advanceBusiness";
import { createOrder, NoPriceError } from "@/src/application/createOrder";
import { createPreview } from "@/src/application/createPreview";
import {
  handOffToOwner,
  type OwnerAlerts,
} from "@/src/application/ownerAlerts";
import type { Business, SiteData } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { Payments } from "@/src/ports/payments";
import type { AgentTools } from "@/src/ports/salesAi";
import type { Store } from "@/src/ports/store";

interface Deps {
  store: Store;
  clock: Clock;
  payments: Payments;
  env: { production: boolean; appUrl?: string };
  alerts?: OwnerAlerts;
}

export interface ToolsResult {
  /** Links made in this turn: they are the only ones a reply may carry. */
  previewUrl: string | null;
  paymentUrl: string | null;
  handedOff: boolean;
  optedOut: boolean;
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
  category: business.category,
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
  };

  const current = async () => {
    const business = await store.getBusiness(businessId);
    if (!business) throw new Error(`Business ${businessId} not found`);
    return business;
  };

  const handoff = async (reason: string) => {
    console.info("Handoff", businessId, reason);
    await handOffToOwner(deps, businessId);
    made.handedOff = true;
    return "The chat now belongs to the owner. Do not answer.";
  };

  // The model only sees a failure as text, and may tell the client it worked.
  const orHandOff = async (action: () => Promise<string>) => {
    try {
      return await action();
    } catch (error) {
      console.warn("Agent tool failed", businessId, error);
      return handoff("a tool failed");
    }
  };

  const tools: AgentTools = {
    async saveBusinessData(patch) {
      const business = await current();
      await store.updateBusiness(businessId, {
        siteData: { ...business.siteData, ...cleanPatch(patch) },
      });
      return "Saved.";
    },

    async renderPreview() {
      const business = await current();
      const name = business.siteData?.name;
      if (!name) return "Ask the client for the business name first.";
      return orHandOff(async () => {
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
      return orHandOff(async () => {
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
      const { phone } = await current();
      if (phone) await store.addOptOut({ phone, createdAt: clock.now() });
      await advanceBusiness(store, businessId, "OPTED_OUT");
      made.optedOut = true;
      return "Opted out. Do not answer.";
    },

    handoff,
  };

  return { tools, result: () => ({ ...made }) };
}

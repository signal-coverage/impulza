import {
  handOffToOwner,
  type OwnerAlerts,
} from "@/src/application/ownerAlerts";
import { senderPhone } from "@/src/domain/sender";
import { canTransition } from "@/src/domain/state";
import type { Store } from "@/src/ports/store";

export interface DeliveryFailure {
  externalId: string;
  /** WhatsApp id the message was addressed to. */
  recipient: string;
  reason: "NOT_ON_WHATSAPP" | "OTHER";
}

/** WhatsApp reports most failures after accepting the send. */
export async function recordDeliveryFailure(
  deps: { store: Store; alerts?: OwnerAlerts },
  failure: DeliveryFailure,
): Promise<void> {
  const { store } = deps;
  const message = await store.findMessageByExternalId(failure.externalId);
  if (message?.direction !== "OUT") return;
  const business = await store.getBusiness(message.businessId);
  if (!business) return;
  await store.updateMessage(message.id, { status: "FAILED" });
  // A reply or a download link was already taken as sent: someone has to know.
  if (message.kind !== "TEMPLATE") {
    await handOffToOwner(deps, message.businessId);
    return;
  }
  if (failure.reason !== "NOT_ON_WHATSAPP") return;

  // In a test run the failed number is the owner's, not the business's.
  if (business.phone !== senderPhone(failure.recipient)) return;
  if (!canTransition(business.state, "UNREACHABLE")) return;
  // It was never reached, so it does not count as contacted.
  await store.updateBusiness(business.id, {
    state: "UNREACHABLE",
    contactedAt: null,
  });
}

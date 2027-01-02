import {
  handOffToOwner,
  type OwnerAlerts,
} from "@/src/application/ownerAlerts";
import { isFarewell } from "@/src/domain/farewell";
import { purposeOf } from "@/src/domain/recontact";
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
  const purpose = message.kind === "TEMPLATE" ? purposeOf(message) : null;
  // A reply, a download link or a resume the owner asked for was already taken
  // as sent: someone has to know.
  if (purpose === null || purpose === "RESUME") {
    // They opted out: there is nothing to send again.
    if (isFarewell(message.body)) return;
    // Of the system's own texts that leaves the download link of a paid site,
    // which the owner has to send.
    if (message.author === "SYSTEM") {
      await handOffToOwner(deps, message.businessId);
    } else {
      await deps.alerts?.send({
        kind: "REPLY_FAILED",
        businessId: message.businessId,
        reason: "NOT_SENT",
      });
    }
    return;
  }
  // A failed follow-up says nothing new: the first message did arrive.
  if (purpose !== "FIRST" || failure.reason !== "NOT_ON_WHATSAPP") return;

  // In a test run the failed number is the owner's, not the business's.
  if (business.phone !== senderPhone(failure.recipient)) return;
  if (!canTransition(business.state, "UNREACHABLE")) return;
  // It was never reached, so it does not count as contacted.
  await store.updateBusiness(business.id, {
    state: "UNREACHABLE",
    contactedAt: null,
  });
}

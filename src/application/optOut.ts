import type { Message } from "@/src/domain/types";
import type { Store } from "@/src/ports/store";

/**
 * Closes what is waiting for an answer. Done when a number opts out, so that
 * whatever is pending later is something the client wrote on their own.
 */
export async function closePending(
  store: Store,
  businessId: string,
  which: (message: Message) => boolean = () => true,
): Promise<void> {
  const inbound = await store.listMessages({ businessId, direction: "IN" });
  for (const message of inbound) {
    if (message.status === "RECEIVED" && which(message)) {
      await store.updateMessage(message.id, { status: "HANDLED" });
    }
  }
}

import { Inngest } from "inngest";
import type { Jobs } from "@/src/ports/jobs";

export const EVENTS = {
  inboundMessage: "chat/message.received",
  orderPaid: "order/paid",
} as const;

export function createInngestClient(keys: {
  eventKey?: string;
  signingKey?: string;
}) {
  return new Inngest({ id: "que-te-vean", ...keys });
}

/**
 * Events carry no id on purpose: a later recovery of the same message has to
 * run again, and the handlers are idempotent.
 */
export function createInngestJobs(
  client: ReturnType<typeof createInngestClient>,
): Jobs {
  return {
    async inboundMessage(businessId, messageId) {
      await client.send({
        name: EVENTS.inboundMessage,
        data: { businessId, messageId },
      });
    },
    async deliverOrder(orderId) {
      await client.send({ name: EVENTS.orderPaid, data: { orderId } });
    },
  };
}

import { cron, RetryAfterError } from "inngest";
import { createInngestClient, EVENTS } from "@/src/adapters/inngest/client";
import { TransientAiError } from "@/src/ports/errors";
import type { Jobs } from "@/src/ports/jobs";

const DAILY = "TZ=America/Argentina/Buenos_Aires 0 10 * * *";

/**
 * How long to wait before each new try of a reply the AI provider could not
 * write: about 50 minutes in all, well inside WhatsApp's window.
 */
const REPLY_RETRY_DELAYS = ["1m", "5m", "15m", "30m"] as const;

export interface Handlers extends Jobs {
  daily(): Promise<unknown>;
  /** A delivery that failed every retry. */
  deliveryFailed(orderId: string): Promise<void>;
  /** A reply that failed every retry. */
  replyFailed(businessId: string, messageId: string): Promise<void>;
}

export function createFunctions(
  client: ReturnType<typeof createInngestClient>,
  handlers: Handlers,
) {
  return [
    client.createFunction(
      { id: "daily-outreach", triggers: [cron(DAILY)] },
      async ({ step }) => {
        await step.run("contact", () => handlers.daily());
      },
    ),
    client.createFunction(
      {
        id: "answer-message",
        triggers: [{ event: EVENTS.inboundMessage }],
        // Waiting for a retry does not hold back the next message.
        concurrency: { limit: 1, key: "event.data.businessId" },
        retries: REPLY_RETRY_DELAYS.length as 4,
        onFailure: async ({ event, step }) => {
          const { businessId, messageId } = event.data.event.data;
          await step.run("give-up", () =>
            handlers.replyFailed(businessId, messageId),
          );
        },
      },
      async ({ event, step, attempt }) => {
        await step.run("answer", async () => {
          try {
            await handlers.inboundMessage(
              event.data.businessId,
              event.data.messageId,
            );
          } catch (error) {
            const delay = REPLY_RETRY_DELAYS[attempt];
            if (!(error instanceof TransientAiError) || !delay) throw error;
            throw new RetryAfterError(error.message, delay, { cause: error });
          }
        });
      },
    ),
    client.createFunction(
      {
        id: "deliver-order",
        triggers: [{ event: EVENTS.orderPaid }],
        concurrency: { limit: 1, key: "event.data.orderId" },
        retries: 5,
        onFailure: async ({ event, step }) => {
          await step.run("give-up", () =>
            handlers.deliveryFailed(event.data.event.data.orderId),
          );
        },
      },
      async ({ event, step }) => {
        await step.run("deliver", () =>
          handlers.deliverOrder(event.data.orderId),
        );
      },
    ),
  ];
}

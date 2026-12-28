import { cron } from "inngest";
import { createInngestClient, EVENTS } from "@/src/adapters/inngest/client";
import type { Jobs } from "@/src/ports/jobs";

const DAILY = "TZ=America/Argentina/Buenos_Aires 0 10 * * *";

export interface Handlers extends Jobs {
  daily(): Promise<unknown>;
  /** A delivery that failed every retry. */
  deliveryFailed(orderId: string): Promise<void>;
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
        concurrency: { limit: 1, key: "event.data.businessId" },
      },
      async ({ event, step }) => {
        await step.run("answer", () =>
          handlers.inboundMessage(
            event.data.businessId,
            event.data.messageId,
          ),
        );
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

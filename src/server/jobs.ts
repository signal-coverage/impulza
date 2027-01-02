/** Connects the background jobs to the application. */
import { serve } from "inngest/next";
import type { NextRequest } from "next/server";
import { createInngestClient } from "@/src/adapters/inngest/client";
import {
  createFunctions,
  type Handlers,
} from "@/src/adapters/inngest/functions";
import { runDaily } from "@/src/application/dailyRun";
import { deliverOrder, giveUpDelivery } from "@/src/application/deliverOrder";
import { giveUpReply, handleReply } from "@/src/application/handleReply";
import { enqueuePending } from "@/src/application/replyQueue";
import { inngestKeys, type Container } from "@/src/server/container";
import { inngestConfigured } from "@/src/server/env";

export function jobHandlers(container: Container): Handlers {
  return {
    async daily() {
      const result = await runDaily(container);
      // Replies and deliveries that were paused or never queued.
      await enqueuePending(container);
      return result;
    },
    // The queue tries again later; without it, a failure is reported at once.
    inboundMessage: (businessId, messageId) =>
      handleReply(container, businessId, messageId, { retryTransient: true }),
    replyFailed: (businessId, messageId) =>
      giveUpReply(container, businessId, messageId),
    deliverOrder: (orderId) => deliverOrder(container, orderId),
    deliveryFailed: (orderId) => giveUpDelivery(container, orderId),
  };
}

export async function inngestEndpoint(
  container: Container,
  request: Request,
  method: "GET" | "POST" | "PUT",
): Promise<Response> {
  if (!inngestConfigured(container.env)) {
    return new Response(null, { status: 503 });
  }
  const client = createInngestClient(inngestKeys(container.env));
  const handler = serve({
    client,
    functions: createFunctions(client, jobHandlers(container)),
  });
  return handler[method](request as NextRequest, undefined);
}

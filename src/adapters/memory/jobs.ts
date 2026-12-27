import type { Jobs } from "@/src/ports/jobs";

/**
 * Runs jobs in the calling process, for development without Inngest. Like the
 * real queue, it runs one job at a time per business or order.
 */
export function createInlineJobs(handlers: Jobs): Jobs {
  const tails = new Map<string, Promise<unknown>>();

  function serially(key: string, run: () => Promise<void>): Promise<void> {
    const result = (tails.get(key) ?? Promise.resolve()).then(run);
    const tail = result.catch(() => {});
    tails.set(key, tail);
    void tail.then(() => {
      if (tails.get(key) === tail) tails.delete(key);
    });
    return result;
  }

  return {
    inboundMessage: (businessId, messageId) =>
      serially(`business:${businessId}`, () =>
        handlers.inboundMessage(businessId, messageId),
      ),
    deliverOrder: (orderId) =>
      serially(`order:${orderId}`, () => handlers.deliverOrder(orderId)),
  };
}

/** Recovers work whose job was never queued or did not finish. */
import type { Clock } from "@/src/ports/clock";
import type { Jobs } from "@/src/ports/jobs";
import type { Store } from "@/src/ports/store";

const WINDOW_MS = 24 * 60 * 60_000;

/**
 * A pending message of an opted-out client is one they wrote on their own, so it
 * is answered. Nothing else is sent to them: no delivery.
 */
async function mayBeWorkedOn(
  store: Store,
  businessId: string,
  work: "reply" | "delivery",
): Promise<boolean> {
  const business = await store.getBusiness(businessId);
  if (!business || business.handoff) return false;
  if (work === "reply") return true;
  if (business.state === "OPTED_OUT") return false;
  return !business.phone || !(await store.isOptedOut(business.phone));
}

/** For a redelivered webhook: the message still waiting for its reply. */
export async function pendingReply(
  store: Store,
  externalId: string,
): Promise<{ businessId: string; messageId: string } | null> {
  const message = await store.findMessageByExternalId(externalId);
  if (message?.direction !== "IN" || message.status !== "RECEIVED") {
    return null;
  }
  const { businessId, id: messageId } = message;
  const open = await mayBeWorkedOn(store, businessId, "reply");
  return open ? { businessId, messageId } : null;
}

/**
 * Queues the unanswered messages still inside WhatsApp's window and the paid
 * orders not delivered. The jobs are idempotent.
 */
export async function enqueuePending(deps: {
  store: Store;
  clock: Clock;
  jobs: Jobs;
}): Promise<void> {
  const { store, clock, jobs } = deps;
  if ((await store.getSettings()).paused) return;

  const since = new Date(clock.now().getTime() - WINDOW_MS);
  const latest = new Map(
    (await store.listMessages({ direction: "IN", since }))
      .filter((m) => m.status === "RECEIVED")
      .map((m) => [m.businessId, m.id]),
  );
  const queued = [
    ...[...latest].map(([businessId, messageId]) => ({
      businessId,
      work: "reply" as const,
      run: () => jobs.inboundMessage(businessId, messageId),
    })),
    ...(await store.listOrders({ status: "PAID" })).map(
      ({ id, businessId }) => ({
        businessId,
        work: "delivery" as const,
        run: () => jobs.deliverOrder(id),
      }),
    ),
  ];
  for (const { businessId, work, run } of queued) {
    if (!(await mayBeWorkedOn(store, businessId, work))) continue;
    try {
      await run();
    } catch (error) {
      console.warn("Could not queue pending work", businessId, error);
    }
  }
}

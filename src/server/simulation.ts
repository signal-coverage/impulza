/**
 * Development only: walks the sales flow without WhatsApp or Mercado Pago.
 * Nothing here works in production or next to the real services.
 */
import { TRPCError } from "@trpc/server";
import { confirmPayment } from "@/src/application/confirmPayment";
import { receiveMessage } from "@/src/application/receiveMessage";
import type { Business, BusinessState } from "@/src/domain/types";
import type { Container } from "@/src/server/container";

const NOT_CONTACTED: BusinessState[] = ["NEW", "UNREACHABLE", "OPTED_OUT"];

const refuse = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });
const unavailable = () =>
  new TRPCError({ code: "FORBIDDEN", message: "Not available" });

/** As if the client had written on WhatsApp. */
export async function simulateReply(
  container: Container,
  business: Business,
  body: string,
): Promise<void> {
  const { env, store, jobs, canSimulateReply } = container;
  if (env.production || !canSimulateReply) throw unavailable();
  if (NOT_CONTACTED.includes(business.state) || !business.phone) {
    throw refuse("Only a contacted business can reply.");
  }
  if ((await store.getSettings()).paused) {
    throw refuse("Unpause outreach in Settings first, so the agent can answer.");
  }
  const received = await receiveMessage(container, {
    from: business.phone.replace(/\D/g, ""),
    externalId: `simulated-${crypto.randomUUID()}`,
    kind: "TEXT",
    body,
  });
  if (received?.businessId !== business.id) {
    throw refuse("This number belongs to another business.");
  }
  if (received.reply) {
    await jobs.inboundMessage(received.businessId, received.messageId);
  }
}

/** As if Mercado Pago had approved the payment of the pending order. */
export async function simulatePayment(
  container: Container,
  businessId: string,
): Promise<void> {
  const { env, store, simulatedPayments } = container;
  if (env.production || !simulatedPayments) throw unavailable();
  const order = (
    await store.listOrders({ businessId, status: "PENDING" })
  ).at(-1);
  if (!order) throw refuse("There is no pending order.");
  await confirmPayment(container, simulatedPayments.approve(order));
}

/**
 * Emails the owner about what needs them and would otherwise only show in the
 * panel. An email carries a link to the business, never what was said or who
 * said it.
 */
import { appBaseUrl } from "@/src/application/appUrl";
import type { Mail, Mailer } from "@/src/ports/mailer";
import type { ReversalKind } from "@/src/domain/types";
import type { Store } from "@/src/ports/store";

export type PaymentProblem =
  "MISMATCH" | "PAID_TWICE" | "OPTED_OUT" | "DELETED" | "EXTRA_REVERSED";

/** Why a client's message was left without an answer. */
export type ReplyFailure =
  | "NO_AI_KEY"
  | "NO_SEND_KEY"
  | "AI_ERROR"
  | "AI_UNAVAILABLE"
  | "BAD_REPLY"
  | "NOT_SENT";

export type OwnerAlert =
  | { kind: "HANDOFF"; businessId: string }
  | { kind: "REPLY_FAILED"; businessId: string; reason: ReplyFailure }
  | { kind: "DELETION_REQUEST"; businessId: string }
  | { kind: "DELIVERY_FAILED"; businessId: string; orderId: string }
  | {
      kind: "PAYMENT_RECEIVED";
      businessId: string;
      orderId: string;
      amountArs: number;
    }
  | {
      kind: "PAYMENT_REVERSED";
      reversal: ReversalKind;
      /** Zero when Mercado Pago did not say how much. */
      amountArs: number;
      orderId: string;
      paymentId: string;
      businessId?: string;
    }
  | {
      kind: "PAYMENT_PROBLEM";
      reason: PaymentProblem;
      paymentId: string;
      /** Absent when the business was deleted. */
      businessId?: string;
    };

export interface OwnerAlerts {
  /** Never throws: an email must not break what raised it. */
  send(alert: OwnerAlert): Promise<void>;
}

const PROBLEMS: Record<PaymentProblem, string> = {
  MISMATCH:
    "The amount or currency paid does not match the order, so it was not marked as paid.",
  PAID_TWICE: "The same order was paid twice. Refund the second payment.",
  OPTED_OUT:
    "A business that asked not to be contacted has paid. Nothing will be sent to it.",
  DELETED:
    "A payment arrived for a business you deleted. Nothing is delivered: refund it.",
  EXTRA_REVERSED:
    "A second payment of an order was refunded or charged back. The order keeps its first payment.",
};

const REVERSALS: Record<
  ReversalKind,
  { subject: string; what: string; after: string }
> = {
  PARTIAL_REFUND: {
    subject: "Part of a payment was refunded",
    what: "of an order was refunded",
    after: "The order stands, and the site is delivered as usual.",
  },
  REFUNDED: {
    subject: "A payment was refunded",
    what: "of an order was refunded",
    after: "A site not sent yet will not be sent.",
  },
  CHARGED_BACK: {
    subject: "A payment was charged back",
    what: "of an order is being charged back",
    after:
      "A site not sent yet will not be sent. Check the case in Mercado Pago: answering it has a deadline.",
  },
};

const FAILURES: Record<ReplyFailure, string> = {
  NO_AI_KEY:
    "Zoe has no key for the chosen AI provider, so no reply was written.",
  NO_SEND_KEY: "WhatsApp is not set up, so nothing can be sent.",
  AI_ERROR:
    "Something failed while Zoe was preparing the reply. Check that the AI provider account has credit and a valid key.",
  AI_UNAVAILABLE:
    "The AI provider stayed busy or unreachable through every retry, so no reply was written.",
  BAD_REPLY:
    "Zoe's reply could not be used: it was empty, too long or had a link she was not given.",
  NOT_SENT: "WhatsApp did not take, confirm or deliver the message.",
};

const ars = (amount: number) => `ARS ${amount.toLocaleString("es-AR")}`;

function contentOf(alert: OwnerAlert): Mail {
  switch (alert.kind) {
    case "HANDOFF":
      return {
        subject: "A chat is waiting for you",
        text: "A conversation was handed to you and gets no automatic answer.",
      };
    case "REPLY_FAILED":
      return {
        subject: "A message to a client could not be sent",
        text: `${FAILURES[alert.reason]} The chat is still Zoe's: the client's next message gets another try.`,
        // One a day per business and cause, however many messages arrive.
        key: `reply-failed-${alert.reason}-${alert.businessId}`,
      };
    case "DELETION_REQUEST":
      return {
        subject: "Someone asked to delete their data",
        text: "Read the chat and, if they confirm it, use Delete business. The privacy policy gives 5 business days to delete and 10 calendar days to answer a request for access.",
        key: `deletion-${alert.businessId}`,
      };
    case "DELIVERY_FAILED":
      return {
        subject: "A paid site could not be delivered",
        text: "Sending it failed until the retries ran out, and the chat is now yours. Open the business and send the client the site.",
        key: `delivery-${alert.orderId}`,
      };
    case "PAYMENT_RECEIVED":
      return {
        subject: "A payment was received",
        text: `${ars(alert.amountArs)} was paid. The site is sent automatically: open the business to check it was delivered.`,
        key: `paid-${alert.orderId}`,
      };
    case "PAYMENT_REVERSED": {
      const { subject, what, after } = REVERSALS[alert.reversal];
      const amount = alert.amountArs ? ars(alert.amountArs) : "Some";
      return {
        subject,
        text: `${amount} ${what}. ${after}\nPayment number: ${alert.paymentId}`,
        key: `reversal-${alert.orderId}-${alert.reversal}-${alert.amountArs}`,
      };
    }
    case "PAYMENT_PROBLEM":
      return {
        subject: "A payment needs your attention",
        text: `${PROBLEMS[alert.reason]}\nPayment number: ${alert.paymentId}`,
        key: `problem-${alert.reason}-${alert.paymentId}`,
      };
  }
}

export function createOwnerAlerts(
  mailer: Mailer,
  env: { production: boolean; appUrl?: string },
): OwnerAlerts {
  const linkTo = (businessId: string) => {
    try {
      return `\n\n${appBaseUrl(env)}/businesses/${businessId}`;
    } catch {
      return "";
    }
  };

  return {
    async send(alert) {
      try {
        const mail = contentOf(alert);
        const link = alert.businessId ? linkTo(alert.businessId) : "";
        await mailer.send({ ...mail, text: `${mail.text}${link}` });
      } catch (error) {
        console.warn("Could not email the owner", alert.kind, error);
      }
    },
  };
}

/**
 * Leaves the chat to the owner and emails them, once: a chat already theirs
 * raises nothing again.
 */
export async function handOffToOwner(
  deps: { store: Store; alerts?: OwnerAlerts },
  businessId: string,
): Promise<void> {
  const business = await deps.store.getBusiness(businessId);
  if (!business || business.handoff) return;
  await deps.store.updateBusiness(businessId, { handoff: true });
  await deps.alerts?.send({ kind: "HANDOFF", businessId });
}

/**
 * Emails the owner about what needs them and would otherwise only show in the
 * panel. An email carries a link to the business, never what was said or who
 * said it.
 */
import { appBaseUrl } from "@/src/application/appUrl";
import type { Mail, Mailer } from "@/src/ports/mailer";
import type { Store } from "@/src/ports/store";

export type PaymentProblem =
  | "MISMATCH"
  | "PAID_TWICE"
  | "OPTED_OUT"
  | "DELETED";

export type OwnerAlert =
  | { kind: "HANDOFF"; businessId: string }
  | { kind: "DELETION_REQUEST"; businessId: string }
  | { kind: "DELIVERY_FAILED"; businessId: string; orderId: string }
  | {
      kind: "PAYMENT_RECEIVED";
      businessId: string;
      orderId: string;
      amountArs: number;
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
};

function contentOf(alert: OwnerAlert): Mail {
  switch (alert.kind) {
    case "HANDOFF":
      return {
        subject: "A chat is waiting for you",
        text: "A conversation was handed to you and gets no automatic answer.",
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
        text: `ARS ${alert.amountArs.toLocaleString("es-AR")} was paid. The site is sent automatically: open the business to check it was delivered.`,
        key: `paid-${alert.orderId}`,
      };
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

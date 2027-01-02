import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeMessenger } from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import { createFakePayments } from "@/src/adapters/memory/payments";
import type { MemoryData } from "@/src/adapters/memory/store";
import { createAgentTools } from "@/src/application/agentTools";
import { confirmPayment } from "@/src/application/confirmPayment";
import { deliverOrder } from "@/src/application/deliverOrder";
import { handleReply } from "@/src/application/handleReply";
import {
  createOwnerAlerts,
  handOffToOwner,
  type OwnerAlert,
  type ReplyFailure,
} from "@/src/application/ownerAlerts";
import { recordDeliveryFailure } from "@/src/application/recordDeliveryFailure";
import {
  business,
  hoursAgo,
  inbound,
  message,
  outreach,
} from "@/src/application/testFixtures";
import type { Order } from "@/src/domain/types";
import type { Mail } from "@/src/ports/mailer";

const env = { production: true, appUrl: "https://crm.example.com/" };

afterEach(() => vi.restoreAllMocks());

function mailbox(fail = false) {
  const sent: Mail[] = [];
  const mailer = {
    send: vi.fn(async (mail: Mail) => {
      if (fail) throw new Error("Resend is down");
      sent.push(mail);
    }),
  };
  return { sent, mailer };
}

/** Records the alerts raised, whatever they end up saying. */
function recorder() {
  const raised: OwnerAlert[] = [];
  return {
    raised,
    send: vi.fn(async (alert: OwnerAlert) => {
      raised.push(alert);
    }),
  };
}

const order: Order = {
  id: "o1",
  businessId: "b1",
  amountArs: 180_000,
  status: "PENDING",
  preferenceId: "pref",
  paymentId: null,
  paymentUrl: "https://pay.example.com/1",
  downloadToken: "d1",
  createdAt: hoursAgo(2),
};

const client = business("b1", {
  state: "PREVIEW_SENT",
  siteData: null,
});

function setup(data: MemoryData = {}) {
  const alerts = recorder();
  const deps = {
    ...outreach({ businesses: [client], ...data }),
    alerts,
    files: createMemoryFiles(),
    payments: createFakePayments(),
    jobs: {
      inboundMessage: vi.fn(async () => {}),
      deliverOrder: vi.fn(async () => {}),
    },
    env,
  };
  return { deps, alerts, store: deps.store };
}

describe("the alert emails", () => {
  const every: OwnerAlert[] = [
    { kind: "HANDOFF", businessId: "b1" },
    { kind: "DELETION_REQUEST", businessId: "b1" },
    {
      kind: "PAYMENT_RECEIVED",
      businessId: "b1",
      orderId: "o1",
      amountArs: 180_000,
    },
    {
      kind: "PAYMENT_PROBLEM",
      businessId: "b1",
      paymentId: "pay-9",
      reason: "PAID_TWICE",
    },
    { kind: "DELIVERY_FAILED", businessId: "b1", orderId: "o1" },
    { kind: "REPLY_FAILED", businessId: "b1", reason: "AI_ERROR" },
    {
      kind: "PAYMENT_REVERSED",
      businessId: "b1",
      orderId: "o1",
      paymentId: "pay-9",
      reversal: "REFUNDED",
      amountArs: 180_000,
    },
  ];

  it.each(every)("links to the business for $kind", async (alert) => {
    const { sent, mailer } = mailbox();
    await createOwnerAlerts(mailer, env).send(alert);
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).not.toBe("");
    expect(sent[0].text).toContain("https://crm.example.com/businesses/b1");
  });

  it("says how much was paid and keys the email by order", async () => {
    const { sent, mailer } = mailbox();
    await createOwnerAlerts(mailer, env).send(every[2]);
    expect(sent[0].text).toContain("ARS 180.000");
    expect(sent[0].key).toBe("paid-o1");
  });

  it("says a paid site was not sent, once per order", async () => {
    const { sent, mailer } = mailbox();
    await createOwnerAlerts(mailer, env).send(every[4]);
    expect(sent[0].subject).toBe("A paid site could not be delivered");
    expect(sent[0].key).toBe("delivery-o1");
  });

  const notSent = async (reason: ReplyFailure) => {
    const { sent, mailer } = mailbox();
    await createOwnerAlerts(mailer, env).send({
      kind: "REPLY_FAILED",
      businessId: "b1",
      reason,
    });
    return sent[0];
  };

  it.each([
    "NO_AI_KEY",
    "NO_SEND_KEY",
    "AI_ERROR",
    "BAD_REPLY",
    "NOT_SENT",
  ] as const)(
    "says why a message was not sent (%s), once per business",
    async (reason) => {
      const mail = await notSent(reason);
      expect(mail.subject).toBe("A message to a client could not be sent");
      expect(mail.key).toBe(`reply-failed-${reason}-b1`);
      expect(mail.text).toContain("still Zoe's");
      // No variable names.
      expect(mail.text).not.toMatch(/[A-Z]+_[A-Z]+/);
    },
  );

  const reversed = async (
    reversal: "PARTIAL_REFUND" | "REFUNDED" | "CHARGED_BACK",
    amountArs: number,
  ) => {
    const { sent, mailer } = mailbox();
    await createOwnerAlerts(mailer, env).send({
      kind: "PAYMENT_REVERSED",
      orderId: "o1",
      paymentId: "pay-9",
      reversal,
      amountArs,
    });
    return sent[0];
  };

  it.each([
    ["REFUNDED", "A payment was refunded"],
    ["CHARGED_BACK", "A payment was charged back"],
    ["PARTIAL_REFUND", "Part of a payment was refunded"],
  ] as const)(
    "reports a %s by order, kind and amount",
    async (kind, subject) => {
      const mail = await reversed(kind, 1500);
      expect(mail.subject).toBe(subject);
      expect(mail.text).toContain("ARS 1.500");
      expect(mail.text).toContain("pay-9");
      expect(mail.key).toBe(`reversal-o1-${kind}-1500`);
    },
  );

  it("warns that a chargeback has to be answered", async () => {
    expect((await reversed("CHARGED_BACK", 1500)).text).toMatch(/deadline/);
  });

  it("states no amount it was not given", async () => {
    expect((await reversed("PARTIAL_REFUND", 0)).text).not.toContain("ARS");
  });

  it.each([
    "MISMATCH",
    "PAID_TWICE",
    "OPTED_OUT",
    "DELETED",
    "EXTRA_REVERSED",
  ] as const)(
    "names the payment with a %s problem, once per payment",
    async (reason) => {
      const { sent, mailer } = mailbox();
      await createOwnerAlerts(mailer, env).send({
        kind: "PAYMENT_PROBLEM",
        paymentId: "pay-9",
        reason,
      });
      expect(sent[0].text).toContain("pay-9");
      expect(sent[0].key).toBe(`problem-${reason}-pay-9`);
      // A deleted business has no page to link to.
      expect(sent[0].text).not.toContain("/businesses/");
    },
  );

  it("never breaks the caller when the email fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { mailer } = mailbox(true);
    await expect(
      createOwnerAlerts(mailer, env).send(every[0]),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it("still sends without an app URL, with no link", async () => {
    const { sent, mailer } = mailbox();
    await createOwnerAlerts(mailer, { production: true }).send(every[0]);
    expect(sent[0].text).not.toContain("localhost");
    expect(sent[0].text).not.toContain("/businesses/");
  });
});

describe("handing a chat to the owner", () => {
  it("alerts once, however often it happens again", async () => {
    const { deps, alerts, store } = setup();
    await handOffToOwner(deps, "b1");
    await handOffToOwner(deps, "b1");
    expect((await store.getBusiness("b1"))!.handoff).toBe(true);
    expect(alerts.raised).toEqual([{ kind: "HANDOFF", businessId: "b1" }]);
  });

  it("does nothing for a business that is gone", async () => {
    const { deps, alerts } = setup();
    await handOffToOwner(deps, "nope");
    expect(alerts.raised).toEqual([]);
  });

  it("works with no alerts set up", async () => {
    const { store } = setup();
    await handOffToOwner({ store }, "b1");
    expect((await store.getBusiness("b1"))!.handoff).toBe(true);
  });
});

describe("what raises an alert", () => {
  const asked = () => ({
    messages: [
      message("b1", { createdAt: hoursAgo(30) }),
      { ...inbound("b1", hoursAgo(1)), id: "in1", body: "Quiero un humano" },
    ],
  });
  const ai = (intent: "HUMAN" | "OTHER") => ({
    classify: vi.fn(async () => intent),
    reply: vi.fn(async () => "Hola"),
  });

  it("alerts when the client asks for a person", async () => {
    const { deps, alerts } = setup(asked());
    const full = { ...deps, ai: ai("HUMAN") };
    await handleReply(full, "b1", "in1");
    await handleReply(full, "b1", "in1");
    expect(alerts.raised).toEqual([{ kind: "HANDOFF", businessId: "b1" }]);
  });

  it("handles the message even when the email fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { deps, store } = setup(asked());
    const { mailer } = mailbox(true);
    const alerts = createOwnerAlerts(mailer, env);
    await handleReply({ ...deps, alerts, ai: ai("HUMAN") }, "b1", "in1");
    expect((await store.getBusiness("b1"))!.handoff).toBe(true);
    expect(mailer.send).toHaveBeenCalledOnce();
  });

  it("alerts when the agent hands off with its tool", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { deps, alerts } = setup();
    const { tools } = createAgentTools(deps, "b1");
    await tools.handoff("a discount");
    await tools.handoff("a discount");
    expect(alerts.raised).toEqual([{ kind: "HANDOFF", businessId: "b1" }]);
  });

  it("alerts when a download link may or may not have left", async () => {
    const url = "https://crm.example.com/d/d1";
    const { deps, alerts } = setup({
      businesses: [business("b1", { state: "PAID" })],
      orders: [{ ...order, status: "PAID" }],
      messages: [message("b1", { kind: "TEXT", body: url, status: "SENDING" })],
    });
    await deliverOrder({ ...deps, messenger: createFakeMessenger() }, "o1");
    expect(alerts.raised).toEqual([{ kind: "HANDOFF", businessId: "b1" }]);
  });

  it("alerts when WhatsApp reports a reply as not delivered", async () => {
    const { deps, alerts } = setup({
      messages: [
        message("b1", {
          author: "AGENT",
          kind: "TEXT",
          externalId: "wamid.1",
        }),
      ],
    });
    await recordDeliveryFailure(deps, {
      externalId: "wamid.1",
      recipient: "5491123456789",
      reason: "OTHER",
    });
    expect(alerts.raised).toEqual([
      { kind: "REPLY_FAILED", businessId: "b1", reason: "NOT_SENT" },
    ]);
  });
});

describe("payment alerts", () => {
  const received = {
    kind: "PAYMENT_RECEIVED",
    businessId: "b1",
    orderId: "o1",
    amountArs: 180_000,
  };

  it("reports a completed payment once across redeliveries", async () => {
    const { deps, alerts } = setup({ orders: [order] });
    const paymentId = deps.payments.approve(order);
    await confirmPayment(deps, paymentId);
    await confirmPayment(deps, paymentId);
    expect(alerts.raised).toEqual([received]);
  });

  it("reports a payment that does not match, without a second email", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { deps, alerts, store } = setup({ orders: [order] });
    await confirmPayment(deps, deps.payments.approve(order, { amount: 1 }));
    expect((await store.getBusiness("b1"))!.handoff).toBe(true);
    expect(alerts.raised).toEqual([
      expect.objectContaining({
        kind: "PAYMENT_PROBLEM",
        reason: "MISMATCH",
        businessId: "b1",
      }),
    ]);
  });

  it("reports an order paid twice", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { deps, alerts } = setup({ orders: [order] });
    await confirmPayment(deps, deps.payments.approve(order));
    const second = deps.payments.approve(order);
    await confirmPayment(deps, second);
    expect(alerts.raised.at(-1)).toEqual({
      kind: "PAYMENT_PROBLEM",
      reason: "PAID_TWICE",
      businessId: "b1",
      paymentId: second,
    });
  });

  it("reports a payment from a business that opted out as a problem only", async () => {
    const { deps, alerts } = setup({
      businesses: [business("b1", { state: "OPTED_OUT" })],
      orders: [order],
    });
    const paymentId = deps.payments.approve(order);
    await confirmPayment(deps, paymentId);
    await confirmPayment(deps, paymentId);
    expect(alerts.raised).toEqual([
      {
        kind: "PAYMENT_PROBLEM",
        reason: "OPTED_OUT",
        businessId: "b1",
        paymentId,
      },
    ]);
  });

  it("reports a payment for a deleted business", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { deps, alerts } = setup({ businesses: [], orders: [order] });
    const paymentId = deps.payments.approve(order);
    await confirmPayment(deps, paymentId);
    await confirmPayment(deps, paymentId);
    expect(alerts.raised).toEqual([
      { kind: "PAYMENT_PROBLEM", reason: "DELETED", paymentId },
    ]);
  });
});

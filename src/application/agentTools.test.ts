import { describe, expect, it, vi } from "vitest";
import { createFakePayments } from "@/src/adapters/memory/payments";
import { EMAIL_QUESTION } from "@/src/domain/payerEmail";
import type { MemoryData } from "@/src/adapters/memory/store";
import { createAgentTools } from "@/src/application/agentTools";
import {
  business,
  hoursAgo,
  message,
  outreach,
} from "@/src/application/testFixtures";
import type { Order, Preview, SiteData } from "@/src/domain/types";

const prices = { priceLandingArs: 150_000 };

const preview: Preview = {
  token: "t1",
  businessId: "b1",
  data: {} as SiteData,
  createdAt: hoursAgo(1),
  expiresAt: hoursAgo(-300),
};

/** Our email question and what the client wrote after it. */
const answered = (...said: string[]) => [
  message("b1", {
    author: "AGENT",
    kind: "TEXT",
    body: EMAIL_QUESTION,
    createdAt: hoursAgo(1),
  }),
  ...said.map((body, i) =>
    message("b1", {
      direction: "IN",
      author: "CLIENT",
      kind: "TEXT",
      status: "RECEIVED",
      body,
      createdAt: hoursAgo(0.5 - i / 100),
    }),
  ),
];

/** A client who was already asked for their email. */
const ready = { previews: [preview], messages: answered("sin mail") };

function setup(data: MemoryData = {}) {
  const deps = {
    ...outreach({
      businesses: [business("b1", { state: "REPLIED" })],
      settings: prices,
      ...data,
    }),
    payments: createFakePayments(),
    env: { production: false, appUrl: "https://crm.example.com" },
  };
  const agent = createAgentTools(deps, "b1");
  const read = async () => (await deps.store.getBusiness("b1"))!;
  return { deps, ...agent, read };
}

describe("saveBusinessData", () => {
  it("merges trimmed client data", async () => {
    const { tools, read } = setup();
    await tools.saveBusinessData({
      name: "  La Espiga ",
      services: ["pan", " "],
    });
    await tools.saveBusinessData({ hours: "9 a 18" });
    expect((await read()).siteData).toEqual({
      name: "La Espiga",
      services: ["pan"],
      hours: "9 a 18",
    });
  });

  it("never takes photos or unknown fields from the model", async () => {
    const { tools, read } = setup();
    await tools.saveBusinessData({
      name: "x".repeat(5000),
      photos: ["stored:clients/other/a.jpg"],
      price: 1,
    } as never);
    const { siteData } = await read();
    expect(Object.keys(siteData!)).toEqual(["name"]);
    expect(siteData!.name!.length).toBeLessThanOrEqual(120);
  });
});

describe("renderPreview", () => {
  it("asks for the name first", async () => {
    const { tools, result, deps } = setup();
    expect(await tools.renderPreview()).toMatch(/name/i);
    expect(result().previewUrl).toBeNull();
    expect(await deps.store.listPreviews("b1")).toEqual([]);
  });

  it("creates a preview from the saved data", async () => {
    const { tools, result, deps } = setup();
    await tools.saveBusinessData({ name: "La Espiga" });
    const answer = await tools.renderPreview();
    const [created] = await deps.store.listPreviews("b1");
    expect(created.data).toMatchObject({
      name: "La Espiga",
      whatsapp: "+5491123456789",
      category: "bakery",
      services: [],
      photos: [],
    });
    expect(result().previewUrl).toBe(
      `https://crm.example.com/p/${created.token}`,
    );
    expect(answer).toContain(result().previewUrl);
  });
});

describe("createPaymentLink", () => {
  it("refuses before a preview exists", async () => {
    const { tools, result, deps } = setup();
    expect(await tools.createPaymentLink()).toMatch(/preview/i);
    expect(await deps.store.listOrders()).toEqual([]);
    expect(result()).toMatchObject({ paymentUrl: null, handedOff: false });
  });

  it("asks for the email before making the first link", async () => {
    const { tools, result, deps } = setup({ previews: [preview] });
    expect(await tools.createPaymentLink()).toMatch(/email/i);
    expect(result()).toMatchObject({ askEmail: true, paymentUrl: null });
    expect(await deps.store.listOrders()).toEqual([]);
    // Asking twice in one turn changes nothing: the question has not left.
    await tools.createPaymentLink();
    expect(result().paymentUrl).toBeNull();
  });

  it("asks again when the question never left", async () => {
    const [question] = answered();
    const { tools, result } = setup({
      previews: [preview],
      messages: [{ ...question, status: "FAILED" }],
    });
    await tools.createPaymentLink();
    expect(result().askEmail).toBe(true);
  });

  it("keeps the address the client answered with and pays with it", async () => {
    const { tools, result, read, deps } = setup({
      previews: [preview],
      messages: answered("es ana@correo.com"),
    });
    const checkout = vi.spyOn(deps.payments, "createCheckout");
    await tools.createPaymentLink();
    expect((await read()).payerEmail).toBe("ana@correo.com");
    expect(checkout).toHaveBeenCalledWith(
      expect.objectContaining({ payerEmail: "ana@correo.com" }),
    );
    expect(result()).toMatchObject({ askEmail: false });
    expect(result().paymentUrl).not.toBeNull();
  });

  it.each(["sin mail", "dale, mandá el link", "ana@@mal"])(
    "makes the link anyway after %j",
    async (said) => {
      const { tools, result, read } = setup({
        previews: [preview],
        messages: answered(said),
      });
      await tools.createPaymentLink();
      expect(result().paymentUrl).not.toBeNull();
      expect(await read()).not.toHaveProperty("payerEmail");
    },
  );

  it("does not ask when a link was already sent", async () => {
    const { tools, result } = setup({
      previews: [preview],
      orders: [
        {
          id: "o1",
          businessId: "b1",
          status: "PENDING",
          amountArs: 150_000,
          preferenceId: "gone",
          paymentUrl: "https://example.com/demo-checkout/o1",
          createdAt: hoursAgo(2),
        } as Order,
      ],
    });
    await tools.createPaymentLink();
    expect(result()).toMatchObject({ askEmail: false });
    expect(result().paymentUrl).not.toBeNull();
  });

  it("charges the price of the settings", async () => {
    const { tools, result, deps } = setup(ready);
    const answer = await tools.createPaymentLink();
    const [order] = await deps.store.listOrders();
    expect(order.amountArs).toBe(150_000);
    expect(result().paymentUrl).toBe(order.paymentUrl);
    expect(answer).toContain(order.paymentUrl);
  });

  it("hands off when there is no price", async () => {
    const { tools, result, read, deps } = setup({
      previews: [preview],
      settings: { priceLandingArs: null },
    });
    await tools.createPaymentLink();
    expect(result()).toMatchObject({ paymentUrl: null, handedOff: true });
    expect((await read()).handoff).toBe(true);
    expect(await deps.store.listOrders()).toEqual([]);
  });

  it("creates no second order once paid", async () => {
    const { tools, result, deps } = setup({
      previews: [preview],
      orders: [{ id: "o1", businessId: "b1", status: "PAID" } as Order],
    });
    expect(await tools.createPaymentLink()).toMatch(/already paid/i);
    expect(result().paymentUrl).toBeNull();
    expect(await deps.store.listOrders()).toHaveLength(1);
  });
});

describe("markOptOut and handoff", () => {
  it("does not take the answer to the email question as an opt-out", async () => {
    const { tools, result, deps } = setup({ messages: answered("no") });
    expect(await tools.markOptOut()).toMatch(/createPaymentLink/);
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(false);
    expect(result().optedOut).toBe(false);
  });

  it("opts out on anything else after the question", async () => {
    const { tools, result } = setup({
      messages: answered("no", "no me escriban más"),
    });
    await tools.markOptOut();
    expect(result().optedOut).toBe(true);
  });

  it("opts the number out", async () => {
    const { tools, result, read, deps } = setup();
    await tools.markOptOut();
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(true);
    expect((await read()).state).toBe("OPTED_OUT");
    expect(result().optedOut).toBe(true);
  });

  it("hands the chat to the owner", async () => {
    const { tools, result, read } = setup();
    await tools.handoff("asks for a person");
    expect((await read()).handoff).toBe(true);
    expect(result().handedOff).toBe(true);
  });
});

describe("quoteService", () => {
  it("only records the request: the chat is not handed off yet", async () => {
    const { tools, result, read, deps } = setup();
    expect(await tools.quoteService()).toMatch(/do not answer/i);
    expect(result()).toMatchObject({ askedQuote: true, handedOff: false });
    expect((await read()).handoff).toBe(false);
    expect(deps.messenger.sent).toEqual([]);
  });
});

// The model only sees a failed tool as text, and may carry on as if it worked.
describe("a tool that fails", () => {
  it("reports the failure when the payment link cannot be made", async () => {
    const { tools, result, read, deps } = setup(ready);
    deps.payments.createCheckout = async () => {
      throw new Error("Mercado Pago order failed: 500");
    };
    await tools.createPaymentLink();
    expect(result()).toMatchObject({
      paymentUrl: null,
      handedOff: false,
      failed: true,
    });
    expect((await read()).handoff).toBe(false);
  });

  it("reports the failure when the preview cannot be made", async () => {
    const { tools, result, read, deps } = setup();
    deps.store.insertPreview = async () => {
      throw new Error("database down");
    };
    await tools.saveBusinessData({ name: "La Espiga" });
    await tools.renderPreview();
    expect(result()).toMatchObject({
      previewUrl: null,
      handedOff: false,
      failed: true,
    });
    expect((await read()).handoff).toBe(false);
  });
});

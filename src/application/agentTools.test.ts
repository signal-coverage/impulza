import { describe, expect, it } from "vitest";
import { createFakePayments } from "@/src/adapters/memory/payments";
import type { MemoryData } from "@/src/adapters/memory/store";
import { createAgentTools } from "@/src/application/agentTools";
import { business, hoursAgo, outreach } from "@/src/application/testFixtures";
import type { Order, Preview, SiteData } from "@/src/domain/types";

const prices = { priceLandingArs: 150_000 };

const preview: Preview = {
  token: "t1",
  businessId: "b1",
  data: {} as SiteData,
  createdAt: hoursAgo(1),
  expiresAt: hoursAgo(-300),
};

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
    await tools.saveBusinessData({ name: "  La Espiga ", services: ["pan", " "] });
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

  it("charges the price of the settings", async () => {
    const { tools, result, deps } = setup({ previews: [preview] });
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

// The model only sees a failed tool as text, and may carry on as if it worked.
describe("a tool that fails", () => {
  it("hands off when the payment link cannot be made", async () => {
    const { tools, result, read, deps } = setup({ previews: [preview] });
    deps.payments.createPreference = async () => {
      throw new Error("Mercado Pago preference failed: 500");
    };
    await tools.createPaymentLink();
    expect(result()).toMatchObject({ paymentUrl: null, handedOff: true });
    expect((await read()).handoff).toBe(true);
  });

  it("hands off when the preview cannot be made", async () => {
    const { tools, result, read, deps } = setup();
    deps.store.insertPreview = async () => {
      throw new Error("database down");
    };
    await tools.saveBusinessData({ name: "La Espiga" });
    await tools.renderPreview();
    expect(result()).toMatchObject({ previewUrl: null, handedOff: true });
    expect((await read()).handoff).toBe(true);
  });
});

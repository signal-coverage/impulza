/**
 * What runs without anybody watching, for a user who has not set every key: it
 * leaves the chat to them or does nothing, and logs no error.
 */
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePlaces, fixedClock } from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import {
  createMemoryStore,
  type MemoryData,
} from "@/src/adapters/memory/store";
import { createAgentTools } from "@/src/application/agentTools";
import {
  business,
  hoursAgo,
  inbound,
  message,
  NOW,
} from "@/src/application/testFixtures";
import type { Order, Preview } from "@/src/domain/types";
import { createContainer } from "@/src/server/container";
import { readEnv } from "@/src/server/env";
import { jobHandlers } from "@/src/server/jobs";
import { receivePaymentWebhook } from "@/src/server/mercadoPagoWebhook";

const WHATSAPP = { WHATSAPP_TOKEN: "token", WHATSAPP_PHONE_NUMBER_ID: "1" };
const AI = { ANTHROPIC_API_KEY: "key" };

const fetchFn = vi.fn<typeof fetch>(async () =>
  Response.json({}, { status: 400 }),
);
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchFn.mockClear();
  vi.stubGlobal("fetch", fetchFn);
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A live app, so no fake stands in, with only these variables. */
function app(variables: Record<string, string>, data: MemoryData = {}) {
  const store = createMemoryStore({
    ...data,
    settings: { paused: false, priceLandingArs: 1000, ...data.settings },
  });
  const container = createContainer(
    readEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://db",
      ...variables,
    }),
    { store, clock: fixedClock(NOW), files: createMemoryFiles() },
    { db: null },
  );
  return { container, store, jobs: jobHandlers(container) };
}

const written = (): MemoryData => ({
  businesses: [business("b1", { state: "REPLIED" })],
  messages: [
    message("b1", { id: "first", createdAt: hoursAgo(30) }),
    { ...inbound("b1", hoursAgo(1)), id: "in1", body: "Hola" },
  ],
});

const preview: Preview = {
  token: "t1",
  businessId: "b1",
  data: {
    name: "La Espiga",
    tagline: "",
    description: "",
    services: [],
    hours: "",
    address: "",
    whatsapp: "",
    photos: [],
    category: "bakery",
  },
  createdAt: hoursAgo(3),
  expiresAt: hoursAgo(-300),
};

describe("a client's message", () => {
  it("waits, quietly, without the key of the AI", async () => {
    const { jobs, store } = app(WHATSAPP, written());

    await jobs.inboundMessage("b1", "in1");

    expect((await store.getBusiness("b1"))?.handoff).toBe(false);
    expect((await store.getMessage("in1"))?.status).toBe("RECEIVED");
    expect(fetchFn).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("the daily run", () => {
  it("does nothing without the keys of WhatsApp", async () => {
    const { jobs } = app(AI, { businesses: [business("b1")] });

    await expect(jobs.daily()).resolves.toEqual({
      contacted: 0,
      unreachable: 0,
      reason: "NOT_CONFIGURED",
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("searches nothing without the Places key", async () => {
    const { jobs, store } = app(WHATSAPP, {
      businesses: [business("b1")],
      targets: [
        {
          id: "s1",
          category: "bakery",
          zone: "Palermo",
          active: true,
          lastRunAt: null,
          zonePlaceId: null,
          radiusKm: null,
        },
      ],
    });

    await expect(jobs.daily()).resolves.toMatchObject({
      contacted: 0,
      reason: "QUEUE_EXHAUSTED",
    });
    expect((await store.getBusiness("b1"))?.state).toBe("NEW");
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("a paid order", () => {
  const order: Order = {
    id: "o1",
    businessId: "b1",
    amountArs: 1000,
    status: "PAID",
    preferenceId: "pref",
    paymentId: "pay-1",
    paymentUrl: "https://pay",
    downloadToken: "d1",
    createdAt: hoursAgo(2),
  };

  it("goes to the user to send without the keys of WhatsApp", async () => {
    const { jobs, store } = app(
      { APP_URL: "https://crm.example.com" },
      { ...written(), orders: [order], previews: [preview] },
    );

    await jobs.deliverOrder("o1");

    expect((await store.getBusiness("b1"))?.handoff).toBe(true);
    expect((await store.getOrder("o1"))?.status).toBe("PAID");
    expect(await store.listMessages({ direction: "OUT" })).toHaveLength(1);
  });
});

describe("a payment link the agent asks for", () => {
  it("is not promised without the Mercado Pago token", async () => {
    const { container, store } = app(AI, {
      ...written(),
      previews: [preview],
    });
    const { tools, result } = createAgentTools(container, "b1");

    await tools.createPaymentLink();

    expect(result()).toMatchObject({ handedOff: true, askEmail: false });
    expect(await store.listOrders({ businessId: "b1" })).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("a payment notification", () => {
  it("is asked for again without the Mercado Pago token", async () => {
    const { container } = app({ MERCADOPAGO_WEBHOOK_SECRET: "secret" });
    const hash = createHmac("sha256", "secret")
      .update("id:ord1;request-id:req-1;ts:1;")
      .digest("hex");

    const response = await receivePaymentWebhook(
      container,
      new Request("https://crm.example.com/hook?data.id=ORD1&type=order", {
        method: "POST",
        headers: {
          "x-signature": `ts=1,v1=${hash}`,
          "x-request-id": "req-1",
        },
      }),
    );

    expect(response.status).toBe(503);
  });
});

describe("a place name without the Places key", () => {
  it("is left blank, without a warning", async () => {
    const { container } = app({});
    await expect(container.directory.get("p1")).resolves.toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it("still warns when a lookup fails", async () => {
    const container = createContainer(readEnv({}), {
      places: {
        ...createFakePlaces(() => []),
        details: async () => {
          throw new Error("down");
        },
      },
    });
    await expect(container.directory.get("p1")).resolves.toBeNull();
    expect(warn).toHaveBeenCalledOnce();
  });
});

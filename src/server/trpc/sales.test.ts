/** The sales flow through the panel API, with the demo fakes. */
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { EMAIL_QUESTION } from "@/src/domain/payerEmail";
import { createFakeMessenger, fixedClock } from "@/src/adapters/memory/fakes";
import { createMemoryStore, type MemoryData } from "@/src/adapters/memory/store";
import {
  business,
  hoursAgo,
  inbound,
  message,
  NOW,
} from "@/src/application/testFixtures";
import type { Order } from "@/src/domain/types";
import { createContainer } from "@/src/server/container";
import { downloadResponse } from "@/src/server/downloadResponse";
import { readEnv } from "@/src/server/env";
import { appRouter } from "@/src/server/trpc/router";

const contacted: MemoryData = {
  businesses: [business("b1", { state: "CONTACTED" })],
  messages: [message("b1")],
  settings: { paused: false, priceLandingArs: 150_000 },
};

function setup(
  data: MemoryData = contacted,
  source: Record<string, string> = { NODE_ENV: "development" },
  messenger = createFakeMessenger(),
) {
  const container = createContainer(readEnv(source), {
    clock: fixedClock(NOW),
    store: createMemoryStore(data),
    messenger,
  });
  const api = appRouter.createCaller({ container, isOwner: true });
  const read = async () => (await container.store.getBusiness("b1"))!;
  return { api, container, messenger, read, store: container.store };
}

const bodies = (messenger: ReturnType<typeof createFakeMessenger>) =>
  messenger.sent.map((m) => (m.kind === "TEXT" ? m.body : ""));

describe("business.reply", () => {
  const replied: MemoryData = {
    ...contacted,
    businesses: [business("b1", { state: "REPLIED" })],
    messages: [{ ...inbound("b1", hoursAgo(1)), id: "in1" }],
  };

  it("takes over the chat and answers the pending messages", async () => {
    const { api, read, store, messenger } = setup(replied);
    await api.business.reply({ id: "b1", body: "Hola, soy yo" });
    expect(bodies(messenger)).toEqual(["Hola, soy yo"]);
    expect((await read()).handoff).toBe(true);
    expect((await store.getMessage("in1"))?.status).toBe("HANDLED");
  });

  it("keeps the photos the client sent before answering", async () => {
    const { api, read } = setup({
      ...replied,
      messages: [
        {
          ...inbound("b1", hoursAgo(1)),
          id: "img",
          kind: "IMAGE",
          mediaId: "media-1",
        },
      ],
    });
    await api.business.reply({ id: "b1", body: "Gracias" });
    expect((await read()).siteData?.photos).toEqual([
      "stored:clients/b1/img.png",
    ]);
  });

  it("holds the chat before the message leaves", async () => {
    let held = false;
    const messenger = createFakeMessenger(async () => {
      held = (await context.read()).handoff;
      return { ok: true, externalId: "w1" };
    });
    const context = setup(replied, undefined, messenger);
    await context.api.business.reply({ id: "b1", body: "Hola" });
    expect(held).toBe(true);
  });

  it("leaves the chat as it was when nothing left", async () => {
    const { api, read } = setup({
      ...replied,
      messages: [inbound("b1", hoursAgo(30))],
    });
    await expect(api.business.reply({ id: "b1", body: "Hola" })).rejects.toThrow(
      "24 hours",
    );
    expect((await read()).handoff).toBe(false);
  });

  it("keeps the chat when the message may have left", async () => {
    const messenger = createFakeMessenger(() => {
      throw new Error("timeout");
    });
    const { api, read } = setup(replied, undefined, messenger);
    await expect(
      api.business.reply({ id: "b1", body: "Hola" }),
    ).rejects.toThrow();
    expect((await read()).handoff).toBe(true);
  });
});

describe("the demo sales walk", () => {
  it("goes from a simulated reply to the ZIP", async () => {
    const { api, container, messenger, read } = setup();

    await api.business.simulateReply({ id: "b1", body: "Hola, me interesa" });
    let detail = await api.business.get({ id: "b1" });
    expect(detail.previewPath).toMatch(/^\/p\/.{43}$/);
    expect(bodies(messenger).at(-1)).toContain(detail.previewPath);
    expect((await read()).state).toBe("PREVIEW_SENT");
    expect(detail).toMatchObject({
      canSimulateReply: true,
      canSimulatePayment: true,
      downloadPath: null,
    });

    // The email is asked for first, with no link yet.
    await api.business.simulateReply({ id: "b1", body: "Me gusta, quiero" });
    expect(bodies(messenger).at(-1)).toBe(EMAIL_QUESTION);
    expect((await api.business.get({ id: "b1" })).order).toBeNull();

    await api.business.simulateReply({ id: "b1", body: "ana@example.com" });
    detail = await api.business.get({ id: "b1" });
    expect(detail.business.payerEmail).toBe("ana@example.com");
    expect(detail.order).toMatchObject({
      status: "PENDING",
      amountArs: 150_000,
    });
    expect(bodies(messenger).at(-1)).toContain(detail.order!.paymentUrl);
    expect(bodies(messenger).join()).not.toContain("/d/");

    await api.business.simulatePayment({ id: "b1" });
    detail = await api.business.get({ id: "b1" });
    expect(detail.order?.status).toBe("DELIVERED");
    expect((await read()).state).toBe("DELIVERED");
    expect(bodies(messenger).at(-1)).toContain(detail.downloadPath);

    const token = detail.downloadPath!.slice("/d/".length);
    const zip = await downloadResponse(container, token);
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual(["index.html", "styles.css"]);
  });
});

describe("business.simulateReply", () => {
  const send = (api: ReturnType<typeof setup>["api"]) =>
    api.business.simulateReply({ id: "b1", body: "Hola" });

  it.each([
    ["in production", { NODE_ENV: "production" }],
    [
      "next to a real WhatsApp",
      {
        NODE_ENV: "development",
        GOOGLE_PLACES_API_KEY: "k",
        WHATSAPP_TOKEN: "t",
        WHATSAPP_PHONE_NUMBER_ID: "1",
      },
    ],
  ])("is refused %s", async (_, source) => {
    const { api, store } = setup(contacted, source);
    await expect(send(api)).rejects.toThrow("Not available");
    expect(await store.listMessages({ direction: "IN" })).toEqual([]);
  });

  it("asks to unpause first", async () => {
    const { api } = setup({ ...contacted, settings: { paused: true } });
    await expect(send(api)).rejects.toThrow("Unpause");
  });

  it("needs a business that was contacted", async () => {
    const { api } = setup({ ...contacted, businesses: [business("b1")] });
    await expect(send(api)).rejects.toThrow("contacted");
  });
});

describe("business.simulatePayment", () => {
  const order: Order = {
    id: "o1",
    businessId: "b1",
    amountArs: 1,
    status: "PENDING",
    preferenceId: null,
    paymentId: null,
    paymentUrl: null,
    downloadToken: "d1",
    createdAt: hoursAgo(1),
  };

  it.each([
    ["in production", { NODE_ENV: "production" }],
    [
      "with Mercado Pago configured",
      { NODE_ENV: "development", MERCADOPAGO_ACCESS_TOKEN: "t" },
    ],
  ])("is refused %s", async (_, source) => {
    const { api, store } = setup({ ...contacted, orders: [order] }, source);
    await expect(api.business.simulatePayment({ id: "b1" })).rejects.toThrow(
      "Not available",
    );
    expect((await store.getOrder("o1"))?.status).toBe("PENDING");
  });

  it("needs a pending order", async () => {
    const { api } = setup();
    await expect(api.business.simulatePayment({ id: "b1" })).rejects.toThrow(
      "no pending order",
    );
  });
});

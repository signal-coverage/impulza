import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { createFakeMessenger } from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import type { MemoryData } from "@/src/adapters/memory/store";
import {
  deliverOrder,
  giveUpDelivery,
} from "@/src/application/deliverOrder";
import {
  business,
  hoursAgo,
  inbound,
  message,
  NOW,
  outreach,
} from "@/src/application/testFixtures";
import type { Order, Preview, SiteData } from "@/src/domain/types";
import type { SendResult } from "@/src/ports/messenger";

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

const data: SiteData = {
  name: "La Espiga",
  tagline: "",
  description: "",
  services: ["Pan"],
  hours: "",
  address: "",
  whatsapp: "",
  photos: ["stored:clients/b1/a.png"],
  category: "bakery",
};

const preview: Preview = {
  token: "t1",
  businessId: "b1",
  data,
  createdAt: hoursAgo(3),
  expiresAt: hoursAgo(-300),
};

const env = { production: false, appUrl: "https://crm.example.com/" };
const link = "https://crm.example.com/d/d1";

async function setup(
  records: MemoryData = {},
  messenger = createFakeMessenger(),
) {
  const deps = {
    ...outreach(
      {
        businesses: [business("b1", { state: "PAID" })],
        orders: [order],
        previews: [preview],
        messages: [inbound("b1", hoursAgo(1))],
        ...records,
      },
      messenger,
    ),
    files: createMemoryFiles(),
    env,
  };
  await deps.files.put("clients/b1/a.png", new Uint8Array([1]), "image/png");
  const read = async () => ({
    order: (await deps.store.getOrder("o1"))!,
    business: (await deps.store.getBusiness("b1"))!,
    zip: await deps.files.get("deliveries/o1.zip"),
  });
  return { deps, read };
}

const answering = (result: SendResult | Error) =>
  createFakeMessenger(() => {
    if (result instanceof Error) throw result;
    return result;
  });

describe("deliverOrder", () => {
  it("zips the site without banner and sends the link", async () => {
    const { deps, read } = await setup();
    await deliverOrder(deps, "o1");
    const after = await read();
    const entries = unzipSync(after.zip!);
    expect(Object.keys(entries).sort()).toEqual([
      "images/photo-1.png",
      "index.html",
      "styles.css",
    ]);
    expect(strFromU8(entries["index.html"])).toContain("La Espiga");
    expect(strFromU8(entries["index.html"])).not.toContain("Propuesta");
    expect(strFromU8(entries["index.html"])).toContain('src="images/photo-1.png"');
    expect(deps.messenger.sent).toEqual([
      expect.objectContaining({
        kind: "TEXT",
        body: `¡Gracias por tu pago! Ya podés descargar tu sitio web desde este enlace privado: ${link}\nZoe, de Impulza`,
      }),
    ]);
    expect(after.order.status).toBe("DELIVERED");
    expect(after.business.state).toBe("DELIVERED");
  });

  it("delivers once", async () => {
    const { deps } = await setup();
    await deliverOrder(deps, "o1");
    await deliverOrder(deps, "o1");
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it("does nothing for an unpaid or unknown order", async () => {
    const { deps, read } = await setup({
      orders: [{ ...order, status: "PENDING" }],
    });
    await deliverOrder(deps, "o1");
    await deliverOrder(deps, "nope");
    expect(deps.messenger.sent).toEqual([]);
    expect((await read()).zip).toBeNull();
  });

  it.each([
    ["paused", { settings: { paused: true } }],
    ["opted out", { optOuts: [{ phone: "+5491123456789", createdAt: hoursAgo(1) }] }],
  ])("keeps the order paid while %s", async (_, records) => {
    const { deps, read } = await setup(records);
    await deliverOrder(deps, "o1");
    const after = await read();
    expect(deps.messenger.sent).toEqual([]);
    expect(after.order.status).toBe("PAID");
    expect(after.zip).not.toBeNull();
    expect(after.business.handoff).toBe(false);
  });

  it("hands off when the 24 hour window is closed", async () => {
    const { deps, read } = await setup({
      messages: [inbound("b1", hoursAgo(30))],
    });
    await deliverOrder(deps, "o1");
    expect((await read()).order.status).toBe("PAID");
    expect((await read()).business.handoff).toBe(true);
  });

  it("throws on a temporary refusal so the job retries, then sends", async () => {
    let calls = 0;
    const messenger = createFakeMessenger(() =>
      calls++ === 0
        ? { ok: false, reason: "TRANSIENT" }
        : { ok: true, externalId: "wamid.2" },
    );
    const { deps, read } = await setup({}, messenger);
    await expect(deliverOrder(deps, "o1")).rejects.toThrow();
    expect((await read()).order.status).toBe("PAID");
    await deliverOrder(deps, "o1");
    expect((await read()).order.status).toBe("DELIVERED");
  });

  it("never sends twice when the outcome is unknown", async () => {
    const messenger = answering(new Error("timeout"));
    const { deps, read } = await setup({}, messenger);
    await expect(deliverOrder(deps, "o1")).rejects.toThrow();
    await deliverOrder(deps, "o1");
    expect(messenger.sent).toHaveLength(1);
    expect((await read()).order.status).toBe("PAID");
    expect((await read()).business.handoff).toBe(true);
  });

  it("hands off when WhatsApp refuses the message", async () => {
    const { deps, read } = await setup(
      {},
      answering({ ok: false, reason: "REJECTED" }),
    );
    await deliverOrder(deps, "o1");
    expect((await read()).order.status).toBe("PAID");
    expect((await read()).business.handoff).toBe(true);
  });

  it("only records the delivery when the link already left", async () => {
    const { deps, read } = await setup({
      messages: [message("b1", { kind: "TEXT", body: `Listo: ${link}` })],
    });
    await deliverOrder(deps, "o1");
    expect(deps.messenger.sent).toEqual([]);
    expect((await read()).order.status).toBe("DELIVERED");
    expect((await read()).business.state).toBe("DELIVERED");
  });

  it("hands off a paid order without a preview", async () => {
    const { deps, read } = await setup({ previews: [] });
    await deliverOrder(deps, "o1");
    expect((await read()).business.handoff).toBe(true);
    expect(deps.messenger.sent).toEqual([]);
  });
});

describe("an order whose money went back", () => {
  const takenBack = { kind: "REFUNDED" as const, amountArs: 1000, at: NOW };

  it.each(["REFUNDED", "CHARGED_BACK"] as const)(
    "sends nothing once it is %s",
    async (kind) => {
      const { deps, read } = await setup({
        orders: [{ ...order, reversal: { ...takenBack, kind } }],
      });
      await deliverOrder(deps, "o1");
      expect(deps.messenger.sent).toEqual([]);
      expect((await read()).order.status).toBe("PAID");
      expect((await read()).zip).toBeNull();
    },
  );

  it("still delivers after a partial refund", async () => {
    const { deps, read } = await setup({
      orders: [{ ...order, reversal: { ...takenBack, kind: "PARTIAL_REFUND" } }],
    });
    await deliverOrder(deps, "o1");
    expect((await read()).order.status).toBe("DELIVERED");
  });

  // It can happen while the site is being built.
  it("sends nothing when the refund arrives while it is built", async () => {
    const { deps } = await setup();
    const put = deps.files.put.bind(deps.files);
    deps.files.put = async (...args) => {
      await put(...args);
      await deps.store.recordReversal("o1", takenBack);
    };
    await deliverOrder(deps, "o1");
    expect(deps.messenger.sent).toEqual([]);
  });

  it("is not reported as a delivery to make by hand", async () => {
    const alerts = { send: vi.fn(async () => {}) };
    const { deps } = await setup({
      orders: [{ ...order, reversal: takenBack }],
    });
    await giveUpDelivery({ ...deps, alerts }, "o1");
    expect(alerts.send).not.toHaveBeenCalled();
  });
});

describe("giveUpDelivery, once the job has no retries left", () => {
  const giving = async (records: MemoryData = {}) => {
    const alerts = { send: vi.fn(async () => {}) };
    const { deps, read } = await setup(records);
    return { deps: { ...deps, alerts }, read, alerts };
  };
  const alert = { kind: "DELIVERY_FAILED", businessId: "b1", orderId: "o1" };

  it("hands the chat to the owner and tells them", async () => {
    const { deps, read, alerts } = await giving();
    await giveUpDelivery(deps, "o1");
    expect((await read()).business.handoff).toBe(true);
    expect((await read()).order.status).toBe("PAID");
    expect(alerts.send.mock.calls).toEqual([[alert]]);
    expect(deps.messenger.sent).toEqual([]);
  });

  // It may have been handed over for something else, long before.
  it("tells them even when the chat is already theirs", async () => {
    const { deps, alerts } = await giving({
      businesses: [business("b1", { state: "PAID", handoff: true })],
    });
    await giveUpDelivery(deps, "o1");
    expect(alerts.send).toHaveBeenCalledWith(alert);
  });

  it.each([
    ["the order was delivered", { orders: [{ ...order, status: "DELIVERED" as const }] }],
    ["the business is gone", { businesses: [] }],
  ])("does nothing when %s", async (_, records) => {
    const { deps, alerts } = await giving(records);
    await giveUpDelivery(deps, "o1");
    expect(alerts.send).not.toHaveBeenCalled();
  });
});

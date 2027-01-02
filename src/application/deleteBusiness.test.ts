import { createFakePlaces } from "@/src/adapters/memory/fakes";
import { describe, expect, it, vi } from "vitest";
import { createFakeMessenger } from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import { createFakePayments } from "@/src/adapters/memory/payments";
import { confirmPayment } from "@/src/application/confirmPayment";
import { deleteBusiness } from "@/src/application/deleteBusiness";
import { buildDelivery, deliverOrder } from "@/src/application/deliverOrder";
import { findCandidates } from "@/src/application/findCandidates";
import { handleReply } from "@/src/application/handleReply";
import { receiveMessage } from "@/src/application/receiveMessage";
import { recordDeliveryFailure } from "@/src/application/recordDeliveryFailure";
import { enqueuePending } from "@/src/application/replyQueue";
import {
  business,
  hoursAgo,
  message,
  outreach,
} from "@/src/application/testFixtures";
import type { Order, SiteData } from "@/src/domain/types";
import type { PlacesClient } from "@/src/ports/places";
import { downloadResponse } from "@/src/server/downloadResponse";
import { previewResponse } from "@/src/server/previewResponse";

const PHONE = "+5491123456789";
const PHOTO = "clients/b1/img.png";
const bytes = new Uint8Array([1, 2, 3]);

const siteData: SiteData = {
  name: "La Espiga",
  tagline: "",
  description: "",
  services: ["pan"],
  hours: "",
  address: "Calle 1",
  whatsapp: PHONE,
  photos: [`stored:${PHOTO}`],
  category: "bakery",
};

const order = (id: string, overrides: Partial<Order> = {}): Order => ({
  id,
  businessId: "b1",
  amountArs: 150_000,
  status: "PENDING",
  preferenceId: null,
  paymentId: null,
  paymentUrl: null,
  downloadToken: `token-${id}`,
  createdAt: hoursAgo(1),
  ...overrides,
});

async function setup(orders: Order[] = []) {
  const files = createMemoryFiles();
  await files.put(PHOTO, bytes, "image/png");
  await files.put("clients/b1/orphan.png", bytes, "image/png");
  await files.put("clients/b2/img.png", bytes, "image/png");
  for (const { id } of orders) {
    await files.put(`deliveries/${id}.zip`, bytes, "application/zip");
  }
  const deps = {
    ...outreach(
      {
        businesses: [
          business("b1", {
            state: "PREVIEW_SENT",
            siteData,
            contactedAt: hoursAgo(20),
          }),
          business("b2", { phone: "+5491100000002" }),
        ],
        audits: [
          { businessId: "b1", score: 1, findings: [], createdAt: hoursAgo(20) },
        ],
        messages: [
          message("b1", {
            id: "first",
            externalId: "wamid.first",
            createdAt: hoursAgo(20),
          }),
          message("b1", {
            id: "in1",
            direction: "IN",
            author: "CLIENT",
            kind: "TEXT",
            status: "RECEIVED",
            externalId: "wamid.in",
          }),
          message("b2", { id: "other" }),
        ],
        previews: [
          {
            token: "preview",
            businessId: "b1",
            data: siteData,
            createdAt: hoursAgo(2),
            expiresAt: hoursAgo(-300),
          },
        ],
        orders,
      },
      createFakeMessenger(),
    ),
    files,
    payments: createFakePayments(),
    ai: {
      classify: vi.fn(async () => "OTHER" as const),
      reply: vi.fn(async () => "Hola"),
    },
    jobs: {
      inboundMessage: vi.fn(async () => {}),
      deliverOrder: vi.fn(async () => {}),
    },
    env: { production: false, appUrl: "https://crm.example.com" },
  };
  return deps;
}

type Deps = Awaited<ReturnType<typeof setup>>;

const sold = () =>
  setup([
    order("paid", {
      status: "DELIVERED",
      preferenceId: "c1",
      paymentId: "pay-1",
      paymentUrl: "https://pay.example.com/1",
    }),
  ]);

const nothingLeft = async (deps: Deps) => {
  expect(await deps.store.getBusiness("b1")).toBeNull();
  expect(await deps.store.listMessages({ businessId: "b1" })).toEqual([]);
  expect(await deps.files.get(PHOTO)).toBeNull();
};

describe("deleteBusiness", () => {
  it("removes what the privacy policy says it removes", async () => {
    const deps = await sold();
    expect(await deleteBusiness(deps, "b1")).toBe(true);

    await nothingLeft(deps);
    expect(await deps.store.getAudit("b1")).toBeNull();
    expect(await deps.store.listPreviews("b1")).toEqual([]);
    expect(await deps.files.get("clients/b1/orphan.png")).toBeNull();
    expect(await deps.files.get("deliveries/paid.zip")).toBeNull();
    // The number stays on the opt-out list, and the payment on record.
    expect(await deps.store.isOptedOut(PHONE)).toBe(true);
    expect(await deps.store.listOrders({ businessId: "b1" })).toMatchObject([
      { amountArs: 150_000, paymentId: "pay-1", paymentUrl: null },
    ]);
    // Nobody else loses anything.
    expect(await deps.store.getBusiness("b2")).not.toBeNull();
    expect(await deps.store.listMessages()).toHaveLength(1);
    expect(await deps.files.get("clients/b2/img.png")).toEqual(bytes);
    expect(deps.messenger.sent).toEqual([]);
  });

  it("stops the preview and download links", async () => {
    const deps = await sold();
    await deleteBusiness(deps, "b1");
    const preview = await previewResponse(deps, "preview", "index.html");
    expect(preview.status).toBe(404);
    expect((await downloadResponse(deps, "token-paid")).status).toBe(404);
  });

  it("leaves nothing waiting when it stops halfway", async () => {
    const deps = await setup();
    const waiting = await deps.store.insertMessage(
      message("b1", {
        direction: "IN",
        author: "CLIENT",
        kind: "TEXT",
        status: "RECEIVED",
      }),
    );
    deps.files.removeByPrefix = async () => {
      throw new Error("storage down");
    };
    await expect(deleteBusiness(deps, "b1")).rejects.toThrow("storage down");
    expect((await deps.store.getMessage(waiting!.id))?.status).toBe("HANDLED");
  });

  it("answers false for a business that is not there", async () => {
    const deps = await setup();
    expect(await deleteBusiness(deps, "missing")).toBe(false);
    await deleteBusiness(deps, "b1");
    expect(await deleteBusiness(deps, "b1")).toBe(false);
  });

  it.each([
    [
      "the file storage",
      (deps: Deps) => vi.spyOn(deps.files, "removeByPrefix"),
    ],
    ["the database", (deps: Deps) => vi.spyOn(deps.store, "eraseBusinessData")],
    ["the last step", (deps: Deps) => vi.spyOn(deps.store, "removeBusiness")],
  ])("can be run again after %s fails", async (_, spyOn) => {
    const deps = await sold();
    spyOn(deps).mockRejectedValueOnce(new Error("down"));
    await expect(deleteBusiness(deps, "b1")).rejects.toThrow("down");
    // Still there to try again, and already unreachable.
    expect(await deps.store.getBusiness("b1")).not.toBeNull();
    expect(await deps.store.isOptedOut(PHONE)).toBe(true);

    expect(await deleteBusiness(deps, "b1")).toBe(true);
    await nothingLeft(deps);
    expect(await deps.files.get("deliveries/paid.zip")).toBeNull();
  });
});

describe("after a business is deleted", () => {
  async function deleted(orders: Order[] = []) {
    const deps = await setup(orders);
    await deleteBusiness(deps, "b1");
    return deps;
  }

  it.each([
    ["the same number", "11 2345-6789"],
    ["a new number", "11 5555-5555"],
  ])("is not found again by a search, with %s", async (_, phone) => {
    const deps = await deleted();
    const places: PlacesClient = {
      ...createFakePlaces(),
      async search() {
        return [
          {
            placeId: "place-b1",
            name: "La Espiga",
            phone,
            website: null,
            address: "Calle 1",
          },
        ];
      },
      async details() {
        return null;
      },
    };
    const target = await deps.store.insertTarget({
      category: "bakery",
      zone: "Palermo",
    });
    expect(await findCandidates({ ...deps, places }, target)).toEqual([]);
    expect(await deps.store.listBusinesses()).toHaveLength(1);
  });

  it.each(["Hola, volví", "BAJA"])(
    "keeps nothing and uses no AI when the number writes %s",
    async (body) => {
      const deps = await deleted();
      const received = await receiveMessage(deps, {
        from: "5491123456789",
        externalId: "wamid.again",
        kind: "TEXT",
        body,
      });
      expect(received).toBeNull();
      expect(await deps.store.listMessages()).toHaveLength(1);
      expect(deps.ai.classify).not.toHaveBeenCalled();
    },
  );

  it("ignores a late delivery status", async () => {
    const deps = await deleted();
    await recordDeliveryFailure(deps, {
      externalId: "wamid.first",
      recipient: "5491123456789",
      reason: "OTHER",
    });
    expect(await deps.store.listMessages()).toHaveLength(1);
  });

  it("does nothing with jobs queued before", async () => {
    const deps = await deleted([
      order("paid", { status: "PAID", paymentId: "pay-1" }),
    ]);
    await handleReply(deps, "b1", "in1");
    await deliverOrder(deps, "paid");
    await enqueuePending(deps);
    expect(deps.messenger.sent).toEqual([]);
    expect(deps.ai.classify).not.toHaveBeenCalled();
    expect(deps.jobs.inboundMessage).not.toHaveBeenCalled();
    expect(deps.jobs.deliverOrder).not.toHaveBeenCalled();
    expect(await deps.files.get("deliveries/paid.zip")).toBeNull();
  });

  it("records a payment made with a link sent before, and delivers nothing", async () => {
    const open = order("open", { preferenceId: "c1" });
    const deps = await deleted([open]);
    const paymentId = deps.payments.approve(open);
    await confirmPayment(deps, paymentId);
    await confirmPayment(deps, paymentId);
    expect(await deps.store.getOrder("open")).toMatchObject({
      status: "PAID",
      paymentId,
    });
    expect(deps.jobs.deliverOrder).not.toHaveBeenCalled();
    expect(deps.messenger.sent).toEqual([]);
  });

  it.each(["PAID", "DELIVERED"] as const)(
    "accepts a repeated or second payment of a %s order",
    async (status) => {
      const paid = order("paid", { status, paymentId: "pay-1" });
      const deps = await deleted([paid]);
      await expect(
        confirmPayment(deps, deps.payments.approve(paid)),
      ).resolves.toBeUndefined();
      expect(deps.jobs.deliverOrder).not.toHaveBeenCalled();
    },
  );
});

describe("work already running when a business is deleted", () => {
  it("sends no reply", async () => {
    const deps = await setup();
    deps.ai.reply.mockImplementation(async () => {
      await deleteBusiness(deps, "b1");
      return "Tarde";
    });
    await handleReply(deps, "b1", "in1");
    expect(deps.messenger.sent).toEqual([]);
    await nothingLeft(deps);
  });

  it("leaves no photo behind", async () => {
    const deps = await setup();
    await deps.store.insertMessage(
      message("b1", {
        direction: "IN",
        author: "CLIENT",
        kind: "IMAGE",
        body: "",
        mediaId: "media-1",
        status: "RECEIVED",
        createdAt: hoursAgo(0),
      }),
    );
    const last = (await deps.store.listMessages({ direction: "IN" })).at(-1)!;
    const download = deps.messenger.downloadMedia;
    deps.messenger.downloadMedia = async (id) => {
      const media = await download(id);
      await deleteBusiness(deps, "b1");
      return media;
    };
    const put = vi.spyOn(deps.files, "put");
    await handleReply(deps, "b1", last.id);
    expect(put).toHaveBeenCalled();
    for (const [key] of put.mock.calls) {
      expect(await deps.files.get(key)).toBeNull();
    }
  });

  it("leaves no ZIP behind", async () => {
    const paid = order("paid", { status: "PAID", paymentId: "pay-1" });
    const deps = await setup([paid]);
    const get = deps.files.get;
    deps.files.get = async (key) => {
      const found = await get(key);
      // While the photos are read to build the page.
      if (key === PHOTO) await deleteBusiness(deps, "b1");
      return found;
    };
    await buildDelivery(deps, paid);
    expect(await get("deliveries/paid.zip")).toBeNull();
  });

  it("keeps no message received at the same moment", async () => {
    const deps = await setup();
    const insert = deps.store.insertMessage;
    deps.store.insertMessage = async (input) => {
      deps.store.insertMessage = insert;
      await deleteBusiness(deps, "b1");
      return insert(input);
    };
    const received = await receiveMessage(deps, {
      from: "5491123456789",
      externalId: "wamid.race",
      kind: "TEXT",
      body: "Hola",
    });
    expect(received).toBeNull();
    expect(await deps.store.listMessages({ businessId: "b1" })).toEqual([]);
  });
});

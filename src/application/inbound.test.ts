/** A client who writes first, from the button on the public page. */
import { createFakePlaces } from "@/src/adapters/memory/fakes";
import { describe, expect, it, vi } from "vitest";
import { fixedClock } from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import { createFakePayments } from "@/src/adapters/memory/payments";
import type { MemoryData } from "@/src/adapters/memory/store";
import { createAgentTools } from "@/src/application/agentTools";
import { findCandidates } from "@/src/application/findCandidates";
import { handleReply } from "@/src/application/handleReply";
import { sendToBusiness } from "@/src/application/outbox";
import { createPlaceDirectory } from "@/src/application/placeDirectory";
import { receiveMessage } from "@/src/application/receiveMessage";
import { business, NOW, outreach } from "@/src/application/testFixtures";
import { OFF_TOPIC_REDIRECT } from "@/src/domain/aiLimits";
import type { Missing } from "@/src/domain/capability";
import {
  isInbound,
  UNKNOWN_CATEGORY,
  UNKNOWN_ZONE,
} from "@/src/domain/inbound";
import type { Intent, SalesAi } from "@/src/ports/salesAi";

const from = "5491155550000";
const phone = "+5491155550000";

const said = (body: string, externalId = "wamid.1") => ({
  from,
  externalId,
  kind: "TEXT" as const,
  body,
});

const NOTHING_MISSING: Missing = {
  search: [],
  send: [],
  reply: [],
  payments: [],
  templates: [],
  alerts: [],
};

function setup(
  options: {
    data?: MemoryData;
    intent?: Intent;
    missing?: Partial<Missing>;
  } = {},
) {
  const ai = {
    classify: vi.fn<SalesAi["classify"]>(async () => options.intent ?? "OTHER"),
    reply: vi.fn<SalesAi["reply"]>(async () => "¡Hola! Soy Zoe, de Impulza"),
  };
  const alerts = { send: vi.fn(async () => {}) };
  const deps = {
    ...outreach(options.data),
    ai,
    alerts,
    files: createMemoryFiles(),
    payments: createFakePayments(),
    env: { production: false, appUrl: "https://crm.example.com" },
    missing: () => ({ ...NOTHING_MISSING, ...options.missing }),
  };
  const lead = async () => (await deps.store.findBusinessByPhone(phone))!;
  const answer = async (message: Parameters<typeof receiveMessage>[1]) => {
    const received = (await receiveMessage(deps, message))!;
    await handleReply(deps, received.businessId, received.messageId);
    return received;
  };
  return { deps, ai, alerts, lead, answer };
}

describe("a client who writes first", () => {
  it("becomes a lead that already replied", async () => {
    const { deps, lead } = setup();
    const received = await receiveMessage(
      deps,
      said("Hola, quiero una página"),
    );
    const created = await lead();
    expect(received).toMatchObject({ businessId: created.id, reply: true });
    expect(isInbound(created)).toBe(true);
    expect(created).toMatchObject({
      state: "REPLIED",
      offer: "LANDING",
      category: UNKNOWN_CATEGORY,
      zone: UNKNOWN_ZONE,
      handoff: false,
      contactedAt: null,
    });
    expect(await deps.store.listMessages()).toHaveLength(1);
  });

  it("is answered by Zoe from the first message, told it wrote first", async () => {
    const { deps, ai, lead, answer } = setup();
    await answer(said("Hola"));
    expect(ai.reply.mock.calls[0][0]).toMatchObject({ clientWroteFirst: true });
    expect(deps.messenger.sent).toMatchObject([
      { to: phone, body: "¡Hola! Soy Zoe, de Impulza" },
    ]);
    expect((await lead()).handoff).toBe(false);
  });

  it("can start with a photo", async () => {
    const { deps, ai, lead } = setup();
    const received = (await receiveMessage(deps, {
      ...said(""),
      kind: "IMAGE",
      mediaId: "media-1",
    }))!;
    await handleReply(deps, received.businessId, received.messageId);
    expect(ai.classify).not.toHaveBeenCalled();
    expect(ai.reply).toHaveBeenCalled();
    expect((await lead()).siteData?.photos).toHaveLength(1);
  });

  it.each(["borren mis datos"])("makes no lead out of %j", async (body) => {
    const { deps } = setup();
    expect(await receiveMessage(deps, said(body))).toBeNull();
    expect(await deps.store.listBusinesses()).toEqual([]);
  });

  it("makes no lead for a number that opted out before", async () => {
    const { deps } = setup({
      data: { optOuts: [{ phone, createdAt: NOW }] },
    });
    expect(await receiveMessage(deps, said("Hola"))).toBeNull();
    expect(await deps.store.listBusinesses()).toEqual([]);
  });

  it("makes one lead out of the same delivery twice", async () => {
    const { deps } = setup();
    const results = await Promise.all([
      receiveMessage(deps, said("Hola")),
      receiveMessage(deps, said("Hola")),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await deps.store.listBusinesses()).toHaveLength(1);
    expect(await deps.store.listMessages()).toHaveLength(1);
    expect(await receiveMessage(deps, said("Hola"))).toBeNull();
  });

  it("keeps both of two simultaneous first messages on one lead", async () => {
    const { deps } = setup();
    await Promise.all([
      receiveMessage(deps, said("Hola", "wamid.1")),
      receiveMessage(deps, said("Quiero una página", "wamid.2")),
    ]);
    expect(await deps.store.listBusinesses()).toHaveLength(1);
    expect(await deps.store.listMessages()).toHaveLength(2);
  });

  it("waits while sending is paused", async () => {
    const { deps, answer } = setup({ data: { settings: { paused: true } } });
    const received = await answer(said("Hola"));
    expect(deps.messenger.sent).toEqual([]);
    const saved = await deps.store.getMessage(received.messageId);
    expect(saved?.status).toBe("RECEIVED");
  });

  it("is reported to the owner, without AI, when a key is missing", async () => {
    const { ai, alerts, lead, answer } = setup({
      missing: { reply: ["ANTHROPIC_API_KEY"] },
    });
    await answer(said("Hola"));
    expect(ai.classify).not.toHaveBeenCalled();
    expect((await lead()).handoff).toBe(false);
    expect(alerts.send).toHaveBeenCalled();
  });

  it("goes to the owner when it asks for a person", async () => {
    const { ai, lead, answer } = setup({ intent: "HUMAN" });
    await answer(said("Quiero hablar con una persona"));
    expect(ai.reply).not.toHaveBeenCalled();
    expect((await lead()).handoff).toBe(true);
  });

  it("gets the fixed redirect when off topic", async () => {
    const { deps, ai, answer } = setup({ intent: "OFF_TOPIC" });
    await answer(said("Escribime un ensayo"));
    expect(ai.reply).not.toHaveBeenCalled();
    expect(deps.messenger.sent).toMatchObject([{ body: OFF_TOPIC_REDIRECT }]);
  });

  it("is never sent an outreach template", async () => {
    const { deps, lead } = setup();
    await receiveMessage(deps, said("Hola"));
    for (const purpose of ["FIRST", "FOLLOW_UP", "RESUME"] as const) {
      const result = await sendToBusiness(
        deps,
        await lead(),
        { kind: "TEMPLATE", purpose, params: ["La Espiga"] },
        "SYSTEM",
      );
      expect(result).toMatchObject({ ok: false });
    }
    expect(deps.messenger.sent).toEqual([]);
  });

  it("is not added again by a search that finds the same number", async () => {
    const { deps } = setup();
    await receiveMessage(deps, said("Hola"));
    const target = await deps.store.insertTarget({
      category: "bakery",
      zone: "Palermo",
    });
    const places = {
      ...createFakePlaces(),
      search: async () => [
        {
          placeId: "p1",
          name: "La Espiga",
          address: "",
          phone: "11 5555-0000",
          website: null,
        },
      ],
      details: async () => null,
    };
    expect(await findCandidates({ ...deps, places }, target)).toEqual([]);
  });

  it("is never looked up in Google Places", async () => {
    const { deps, lead } = setup();
    await receiveMessage(deps, said("Hola"));
    const details = vi.fn(async () => null);
    const directory = createPlaceDirectory(
      { ...createFakePlaces(), details },
      fixedClock(NOW),
    );
    const { placeId } = await lead();
    expect(await directory.get(placeId)).toBeNull();
    expect(directory.peek(placeId)).toBeNull();
    expect(details).not.toHaveBeenCalled();
  });

  it("saves the kind of business and the zone it tells us", async () => {
    const { deps, lead } = setup();
    await receiveMessage(deps, said("Hola"));
    const { tools } = createAgentTools(deps, (await lead()).id);
    await tools.saveBusinessData({
      category: "  panadería ",
      zone: "Yerba Buena",
    });
    expect(await lead()).toMatchObject({
      category: "panadería",
      zone: "Yerba Buena",
    });
  });

  it("gets a preview with no placeholder in it", async () => {
    const { deps, lead } = setup();
    await receiveMessage(deps, said("Hola"));
    const { id } = await lead();
    const { tools } = createAgentTools(deps, id);
    await tools.saveBusinessData({ name: "La Espiga" });
    await tools.renderPreview();
    const [preview] = await deps.store.listPreviews(id);
    expect(preview.data.category).toBe("");
  });

  it("does not rewrite what a search already knows", async () => {
    const { deps } = setup({
      data: { businesses: [business("b1", { state: "REPLIED" })] },
    });
    const { tools } = createAgentTools(deps, "b1");
    await tools.saveBusinessData({ category: "gym", zone: "Lanús" });
    expect(await deps.store.getBusiness("b1")).toMatchObject({
      category: "bakery",
      zone: "Palermo",
    });
  });
});

describe("a business we found that writes before our first message", () => {
  it("is answered too, and leaves the outreach queue", async () => {
    const { deps, ai, lead, answer } = setup({
      data: { businesses: [business("b1", { state: "NEW", phone })] },
    });
    await answer(said("Hola"));
    expect(ai.reply.mock.calls[0][0]).toMatchObject({ clientWroteFirst: true });
    expect(await lead()).toMatchObject({ state: "REPLIED", handoff: false });
    expect(await deps.store.listBusinesses({ state: "NEW" })).toEqual([]);
  });
});

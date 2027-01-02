import { SERVICE_QUOTE_REPLY } from "@/src/domain/services";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createFakeAuditor,
  createFakeMessenger,
  createFakePlaces,
  fixedClock,
} from "@/src/adapters/memory/fakes";
import {
  createMemoryStore,
  type MemoryData,
} from "@/src/adapters/memory/store";
import { createMemorySecrets } from "@/src/adapters/memory/secrets";
import { randomBytes } from "node:crypto";
import type { Business, BusinessState, SiteData } from "@/src/domain/types";
import type { SiteAuditor } from "@/src/ports/auditor";
import type { PlaceSummary } from "@/src/ports/places";
import { createContainer, createContainers } from "@/src/server/container";
import { readEnv } from "@/src/server/env";
import { appRouter } from "@/src/server/trpc/router";

// 2026-12-27 21:30 in Argentina, already the 28th in UTC.
const now = new Date("2026-12-28T00:30:00Z");

const found: PlaceSummary[] = [
  {
    placeId: "new-1",
    name: "Sin Web",
    phone: "11 2222-0001",
    website: null,
    address: "Calle 1",
  },
  {
    placeId: "new-2",
    name: "Con Web",
    phone: "11 2222-0002",
    website: "https://conweb.com.ar",
    address: "Calle 2",
  },
];

const business = (
  id: string,
  state: BusinessState,
  overrides: Partial<Business> = {},
): Business => ({
  id,
  placeId: `place-${id}`,
  state,
  offer: "LANDING",
  category: "bakery",
  zone: "Palermo",
  phone: "+5491100000001",
  siteData: null,
  handoff: false,
  contactedAt: null,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  ...overrides,
});

const places = (ids: string[]): PlaceSummary[] =>
  ids.map((id) => ({
    placeId: `place-${id}`,
    name: `Name ${id}`,
    phone: null,
    website: `https://${id}.com.ar`,
    address: `Address ${id}`,
  }));

function setup(data: MemoryData = {}, auditor?: SiteAuditor, owner = true) {
  const clock = fixedClock(now);
  const messenger = createFakeMessenger();
  const fake = createFakePlaces(
    () => found,
    places(data.businesses?.map((b) => b.id) ?? []),
  );
  /** Every billed details call. */
  const details: string[] = [];
  const container = createContainer(readEnv({ NODE_ENV: "development" }), {
    clock,
    store: createMemoryStore(data),
    places: {
      ...fake,
      details: (placeId) => {
        details.push(placeId);
        return fake.details(placeId);
      },
    },
    auditor: auditor ?? createFakeAuditor(),
    messenger,
  });
  const api = appRouter.createCaller({ container, isOwner: owner });
  return { api, container, store: container.store, messenger, details };
}

describe("access", () => {
  it("rejects anyone who is not the owner", async () => {
    const { api, store } = setup({}, undefined, false);
    const calls = [
      () => api.pipeline.list(),
      () => api.pipeline.matching(),
      () => api.business.get({ id: "a" }),
      () => api.business.setHandoff({ id: "a", handoff: true }),
      () => api.business.markLost({ id: "a" }),
      () => api.business.remove({ id: "a", confirm: true }),
      () => api.settings.get(),
      () => api.settings.update({ paused: false }),
      () => api.zoe.get(),
      () => api.zoe.update({ replyStyle: "direct" }),
      () => api.keys.save({ name: "ANTHROPIC_API_KEY", value: "sk" }),
      () => api.keys.remove({ name: "ANTHROPIC_API_KEY" }),
      () => api.targets.list(),
      () => api.targets.add({ category: "a", zone: "b" }),
      () => api.targets.toggle({ id: "a", active: false }),
      () => api.targets.remove({ id: "a" }),
      () => api.targets.zones(),
      () =>
        api.targets.suggestZones({
          input: "pal",
          sessionToken: crypto.randomUUID(),
        }),
      () => api.run.findNow(),
      () => api.run.dailyNow(),
      () => api.business.reply({ id: "a", body: "hola" }),
      () => api.stats.get(),
      () => api.business.simulateReply({ id: "a", body: "hola" }),
      () => api.business.simulatePayment({ id: "a" }),
      () => api.business.resume({ id: "a" }),
      () => api.templates.get(),
      () =>
        api.templates.create({
          name: "a",
          language: "es_AR",
          category: "MARKETING",
          body: "Hola {{1}}.",
          example: "La Espiga",
        }),
      () =>
        api.templates.edit({
          id: "a",
          category: "MARKETING",
          body: "Hola {{1}}.",
          example: "La Espiga",
        }),
      () => api.templates.choose({ purpose: "FIRST", template: null }),
    ];
    for (const call of calls) {
      await expect(call()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
    expect((await store.getSettings()).paused).toBe(true);
  });
});

describe("the owner's sign-in", () => {
  it.each([
    [true, 1],
    [false, 0],
  ])("is recorded for the owner only (%s)", async (owner, times) => {
    const { container } = setup({}, undefined, owner);
    const record = vi.spyOn(container, "recordOwnerSignIn");
    const api = appRouter.createCaller({ container, isOwner: owner });
    await api.targets.list().catch(() => {});
    expect(record).toHaveBeenCalledTimes(times);
  });
});

describe("business.remove", () => {
  const data = () => ({ businesses: [business("a", "REPLIED")] });

  it("deletes the business and opts its number out", async () => {
    const { api, store } = setup(data());
    await api.business.remove({ id: "a", confirm: true });
    expect(await store.getBusiness("a")).toBeNull();
    expect(await store.isOptedOut("+5491100000001")).toBe(true);
    await expect(api.business.get({ id: "a" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("does nothing without the explicit confirmation", async () => {
    const { api, store } = setup(data());
    for (const input of [{ id: "a" }, { id: "a", confirm: false }]) {
      await expect(api.business.remove(input as never)).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
    expect(await store.getBusiness("a")).not.toBeNull();
    expect(await store.isOptedOut("+5491100000001")).toBe(false);
  });

  it("says when there is no such business", async () => {
    const { api } = setup();
    await expect(
      api.business.remove({ id: "a", confirm: true }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("run.findNow", () => {
  it("creates NEW businesses, audits websites and sends nothing", async () => {
    const { api, store } = setup();
    await api.targets.add({ category: "bakery", zone: "Palermo" });

    const result = await api.run.findNow();

    expect(result).toEqual({
      category: "bakery",
      zone: "Palermo",
      found: 2,
      auditFailures: 0,
    });
    const businesses = await store.listBusinesses();
    expect(businesses.map((b) => b.state)).toEqual(["NEW", "NEW"]);
    expect(await store.getAudit(businesses[0].id)).toBeNull();
    expect((await store.getAudit(businesses[1].id))?.findings).toHaveLength(2);
    expect(await store.listMessages()).toEqual([]);
  });

  it("keeps the candidates when an audit fails", async () => {
    const { api, store } = setup(
      {},
      createFakeAuditor(() => {
        throw new Error("site down");
      }),
    );
    await api.targets.add({ category: "bakery", zone: "Palermo" });

    expect(await api.run.findNow()).toMatchObject({
      found: 2,
      auditFailures: 1,
    });
    expect(await store.listBusinesses()).toHaveLength(2);
  });

  it("takes the active target that ran longest ago", async () => {
    const target = (id: string, active: boolean, lastRunAt: Date | null) => ({
      id,
      category: "bakery",
      zone: id,
      active,
      lastRunAt,
      zonePlaceId: null,
      radiusKm: null,
    });
    const { api } = setup({
      targets: [
        target("recent", true, new Date("2026-12-26T00:00:00Z")),
        target("paused", false, null),
        target("oldest", true, new Date("2026-12-01T00:00:00Z")),
      ],
    });
    expect((await api.run.findNow()).zone).toBe("oldest");
  });

  it("asks for a search target when there is none", async () => {
    await expect(setup().api.run.findNow()).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Add an active search target on the Businesses page first",
    });
  });
});

describe("pipeline.matching", () => {
  const many = Array.from({ length: 25 }, (_, i) =>
    business(`n${i}`, "CONTACTED"),
  );
  const order = (
    id: string,
    businessId: string,
    status: "PENDING" | "PAID",
  ) => ({
    id,
    businessId,
    amountArs: 1000,
    status,
    preferenceId: null,
    paymentId: null,
    paymentUrl: null,
    downloadToken: `d-${id}`,
    createdAt: now,
  });

  it("gives every match, past the first page and with no billed lookup", async () => {
    const { api, details } = setup({ businesses: many });
    const matches = await api.pipeline.matching();
    expect(matches).toHaveLength(25);
    expect(matches[0]).toEqual({
      id: "n0",
      label: "+5491100000001",
      state: "CONTACTED",
      orderStatus: null,
    });
    expect(details).toHaveLength(0);
  });

  it("keeps to the tab and the filters on screen", async () => {
    const { api } = setup({
      businesses: [
        business("a", "CONTACTED"),
        business("b", "REPLIED"),
        business("c", "CONTACTED", { zone: "Almagro" }),
        business("d", "CONTACTED", {
          siteData: { name: "La Espiga" } as SiteData,
        }),
      ],
    });
    const ids = async (input: Parameters<typeof api.pipeline.matching>[0]) =>
      (await api.pipeline.matching(input)).map((match) => match.id);
    const filters = { query: "", offer: "", category: "", zone: "" } as const;

    expect(await ids({ show: "CONTACTED" })).toEqual(["a", "c", "d"]);
    expect(
      await ids({
        show: "CONTACTED",
        filters: { ...filters, zone: "Almagro" },
      }),
    ).toEqual(["c"]);
    expect(await ids({ filters: { ...filters, query: "espiga" } })).toEqual([
      "d",
    ]);
  });

  it("says what each one has at stake with its latest order", async () => {
    const { api } = setup({
      businesses: [
        business("a", "PREVIEW_SENT"),
        business("b", "PAID", { siteData: { name: "La Espiga" } as SiteData }),
      ],
      orders: [order("o1", "a", "PENDING"), order("o2", "b", "PAID")],
    });
    expect(await api.pipeline.matching()).toMatchObject([
      { id: "a", orderStatus: "PENDING" },
      { id: "b", label: "La Espiga", orderStatus: "PAID" },
    ]);
  });
});

describe("pipeline.list and business", () => {
  const data: MemoryData = {
    businesses: [
      business("a", "CONTACTED", { offer: "REDESIGN", contactedAt: now }),
      business("b", "REPLIED", { siteData: { name: "Client's own name" } }),
    ],
    audits: [
      { businessId: "a", score: 20, findings: ["lento"], createdAt: now },
    ],
    messages: [
      {
        id: "m1",
        businessId: "a",
        direction: "OUT",
        author: "SYSTEM",
        kind: "TEMPLATE",
        body: "hola",
        externalId: "x1",
        status: "SENT",
        createdAt: now,
      },
    ],
  };

  it("lists cards with name, address, first finding and message count", async () => {
    const { pages } = await setup(data).api.pipeline.list({
      withAddress: true,
    });
    const [a, b] = pages[0].cards;
    expect(a).toMatchObject({
      id: "a",
      name: "Name a",
      address: "Address a",
      firstFinding: "lento",
      messageCount: 1,
      contactedAt: now,
    });
    expect(b).toMatchObject({
      name: "Client's own name",
      firstFinding: null,
      messageCount: 0,
    });
  });

  it("starts with the first ten and no lookup for stats", async () => {
    const many = Array.from({ length: 25 }, (_, i) =>
      business(`n${i}`, "CONTACTED", { handoff: true }),
    );
    const { api, details } = setup({ businesses: many });

    expect((await api.stats.get()).waiting).toBe(25);
    expect(details).toHaveLength(0);

    const { pages, counts } = await api.pipeline.list();
    expect(pages[0]).toMatchObject({ show: "all", total: 25 });
    expect(pages[0].cards).toHaveLength(10);
    expect(counts.waiting).toBe(25);
    expect(details).toHaveLength(10);
  });

  it("returns the detail with audit and conversation", async () => {
    const detail = await setup(data).api.business.get({ id: "a" });
    expect(detail).toMatchObject({
      name: "Name a",
      website: "https://a.com.ar",
      audit: { score: 20 },
      order: null,
    });
    expect(detail.messages.map((m) => m.body)).toEqual(["hola"]);
  });

  it("answers NOT_FOUND for an unknown business", async () => {
    await expect(setup().api.business.get({ id: "x" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("takes over and releases a chat", async () => {
    const { api, store } = setup(data);
    await api.business.setHandoff({ id: "a", handoff: true });
    expect((await store.getBusiness("a"))?.handoff).toBe(true);
    await api.business.setHandoff({ id: "a", handoff: false });
    expect((await store.getBusiness("a"))?.handoff).toBe(false);
  });

  it("marks a business lost and clears its handoff", async () => {
    const { api, store } = setup({
      businesses: [business("a", "REPLIED", { handoff: true })],
    });
    await api.business.markLost({ id: "a" });
    expect(await store.getBusiness("a")).toMatchObject({
      state: "LOST",
      handoff: false,
    });
  });

  it("refuses to mark a paid business lost", async () => {
    const { api } = setup({ businesses: [business("a", "PAID")] });
    await expect(api.business.markLost({ id: "a" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });
});

describe("settings", () => {
  let api: ReturnType<typeof setup>["api"];
  beforeEach(() => {
    api = setup().api;
  });

  it("returns settings and configured services", async () => {
    const result = await api.settings.get();
    expect(result.settings).toMatchObject({ paused: true, dailyCap: 10 });
    expect(result.services).toContainEqual(
      expect.objectContaining({ name: "Zoe's replies", configured: false }),
    );
  });

  it("saves the AI provider and asks for its key instead", async () => {
    await api.settings.update({ aiProvider: "google" });
    const { settings, services } = await api.settings.get();
    expect(settings.aiProvider).toBe("google");
    const ai = services.find((service) => service.name === "Zoe's replies");
    expect(ai?.provider).toBe("google");
    expect(ai?.variables.map((variable) => variable.name)).toEqual([
      "GOOGLE_GENERATIVE_AI_API_KEY",
    ]);
  });

  it("refuses an AI provider it does not know", async () => {
    await expect(
      api.settings.update({ aiProvider: "mistral" as never }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("saves valid settings and normalizes the test recipient", async () => {
    await api.settings.update({
      paused: false,
      dailyCap: 50,
      testRecipient: "011 15-2345-6789",
      priceLandingArs: 1,
    });
    expect((await api.settings.get()).settings).toEqual({
      paused: false,
      dailyCap: 50,
      testRecipient: "+5491123456789",
      priceLandingArs: 1,
      priceRedesignArs: null,
      followUpEnabled: false,
      templates: {},
      aiProvider: "anthropic",
      quoteMessage: null,
      replyStyle: "balanced",
    });
    await api.settings.update({ testRecipient: null, priceLandingArs: null });
    expect((await api.settings.get()).settings).toMatchObject({
      testRecipient: null,
      priceLandingArs: null,
    });
  });

  it.each([
    { dailyCap: 0 },
    { dailyCap: 51 },
    { dailyCap: 1.5 },
    { priceLandingArs: 0 },
    { priceRedesignArs: -1 },
    { testRecipient: "123" },
  ])("rejects %j", async (input) => {
    await expect(api.settings.update(input)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect((await api.settings.get()).settings.dailyCap).toBe(10);
  });
});

describe("targets", () => {
  it("adds, toggles and removes", async () => {
    const { api } = setup();
    const target = await api.targets.add({
      category: "  bakery ",
      zone: "Palermo",
    });
    expect(target.category).toBe("bakery");
    await api.targets.toggle({ id: target.id, active: false });
    expect((await api.targets.list())[0].active).toBe(false);
    await api.targets.remove({ id: target.id });
    expect(await api.targets.list()).toEqual([]);
  });

  it("rejects blank values", async () => {
    await expect(
      setup().api.targets.add({ category: " ", zone: "Palermo" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  const sessionToken = "6f1c2a8e-6a3e-4b0e-9d55-2f0f4d1d9a10";
  const located = {
    category: "bakery",
    zone: "Palermo",
    zonePlaceId: "demo-zone-palermo",
  };

  it("suggests zones from three letters on", async () => {
    const { api } = setup();
    await expect(
      api.targets.suggestZones({ input: " pa ", sessionToken }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const found = await api.targets.suggestZones({
      input: "san mart",
      sessionToken,
    });
    expect(found.length).toBeGreaterThan(1);
    expect(new Set(found.map((zone) => zone.detail)).size).toBe(found.length);
  });

  it("keeps the place id and radius, and none of Google's words", async () => {
    const { api, store } = setup();
    await api.targets.add({ ...located, radiusKm: 5, sessionToken });
    expect(await store.listTargets()).toEqual([
      expect.objectContaining({ ...located, radiusKm: 5 }),
    ]);
    expect(JSON.stringify(await store.listTargets())).not.toContain("CABA");
    expect(await api.targets.zones()).toEqual({
      "demo-zone-palermo": expect.stringContaining("CABA"),
    });
  });

  it("asks nothing about places for targets without a location", async () => {
    const { api } = setup();
    await api.targets.add({ category: "bakery", zone: "Palermo" });
    expect(await api.targets.zones()).toEqual({});
  });

  it("refuses a location Google does not have", async () => {
    const { api, store } = setup();
    await expect(
      api.targets.add({ ...located, zonePlaceId: "gone" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await store.listTargets()).toEqual([]);
  });

  it.each([
    { category: "a", zone: "b", radiusKm: 5 },
    { ...located, radiusKm: 3 },
  ])("rejects the radius of %j", async (input) => {
    await expect(setup().api.targets.add(input as never)).rejects.toMatchObject(
      { code: "BAD_REQUEST" },
    );
  });
});

describe("stats.get", () => {
  const reply = (businessId: string, id: string, createdAt: string) => ({
    id,
    businessId,
    direction: "IN" as const,
    author: "CLIENT" as const,
    kind: "TEXT" as const,
    body: "hola",
    externalId: id,
    status: "HANDLED" as const,
    createdAt: new Date(createdAt),
  });
  const order = (
    businessId: string,
    status: "PENDING" | "PAID" | "DELIVERED",
    amountArs: number,
  ) => ({
    id: `o-${businessId}`,
    businessId,
    amountArs,
    status,
    preferenceId: null,
    paymentId: null,
    paymentUrl: null,
    downloadToken: `d-${businessId}`,
    createdAt: now,
  });

  it("is all zeros with no contacts", async () => {
    const stats = await setup().api.stats.get();
    expect(stats).toMatchObject({ successRate: 0, waiting: 0, receivedArs: 0 });
    expect(stats.days.map((d) => d.date)).toEqual([
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
    expect(stats.days.every((d) => d.contacted + d.replied === 0)).toBe(true);
  });

  it("counts by Argentina day and only paid money", async () => {
    const { api } = setup({
      businesses: [
        // 23:00 on the 26th in Argentina, the 27th in UTC.
        business("a", "PAID", {
          contactedAt: new Date("2026-12-27T02:00:00Z"),
        }),
        business("b", "DELIVERED", { contactedAt: now }),
        business("c", "PREVIEW_SENT", { contactedAt: now, handoff: true }),
        business("d", "CONTACTED", {
          contactedAt: new Date("2026-11-01T12:00:00Z"),
        }),
        business("e", "OPTED_OUT", { handoff: true }),
      ],
      messages: [
        reply("a", "r1", "2026-12-27T02:30:00Z"),
        reply("a", "r2", "2026-12-27T20:00:00Z"),
        reply("c", "r3", "2026-12-27T20:00:00Z"),
      ],
      orders: [
        order("a", "PAID", 100),
        order("b", "DELIVERED", 200),
        order("c", "PENDING", 400),
      ],
    });

    const stats = await api.stats.get();

    expect(stats.days.slice(3)).toEqual([
      { date: "2026-12-26", contacted: 1, replied: 1 },
      { date: "2026-12-27", contacted: 2, replied: 1 },
    ]);
    expect(stats.successRate).toBe(0.5);
    expect(stats.waiting).toBe(1);
    expect(stats.receivedArs).toBe(300);
  });
});

describe("business.reply", () => {
  const data = (inboundAt: Date): MemoryData => ({
    settings: { paused: false },
    businesses: [business("a", "REPLIED", { handoff: true })],
    messages: [
      {
        id: "m1",
        businessId: "a",
        direction: "IN",
        author: "CLIENT",
        kind: "TEXT",
        body: "hola",
        externalId: "in-1",
        status: "RECEIVED",
        createdAt: inboundAt,
      },
    ],
  });
  const reply = { id: "a", body: "  Le respondo yo.  " };

  it("sends the owner's message", async () => {
    const { api, store, messenger } = setup(data(now));
    await api.business.reply(reply);
    expect(messenger.sent).toEqual([
      { to: "+5491100000001", kind: "TEXT", body: "Le respondo yo." },
    ]);
    expect((await store.listMessages()).at(-1)).toMatchObject({
      author: "OWNER",
      status: "SENT",
    });
  });

  it("says why a message after 24 hours is refused", async () => {
    const { api, messenger } = setup(data(new Date("2026-12-26T00:00:00Z")));
    await expect(api.business.reply(reply)).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("24 hours"),
    });
    expect(messenger.sent).toEqual([]);
  });

  it("says why nothing is sent while paused", async () => {
    const { api } = setup({ ...data(now), settings: { paused: true } });
    await expect(api.business.reply(reply)).rejects.toMatchObject({
      message: expect.stringContaining("paused"),
    });
  });

  it("rejects an empty message and an unknown business", async () => {
    const { api } = setup(data(now));
    await expect(
      api.business.reply({ id: "a", body: "   " }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      api.business.reply({ id: "x", body: "hola" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("run.dailyNow", () => {
  it("contacts candidates once outreach is unpaused", async () => {
    const { api, messenger } = setup();
    await api.targets.add({ category: "bakery", zone: "Palermo" });
    expect(await api.run.dailyNow()).toMatchObject({ reason: "PAUSED" });
    expect(messenger.sent).toEqual([]);

    await api.settings.update({ paused: false });
    expect(await api.run.dailyNow()).toMatchObject({ contacted: 2 });
    expect(messenger.sent).toHaveLength(2);
  });
});

describe("business.resume", () => {
  const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
  const sent = {
    businessId: "a",
    direction: "OUT" as const,
    author: "SYSTEM" as const,
    kind: "TEMPLATE" as const,
    body: "hola",
    externalId: "x1",
    status: "SENT" as const,
    createdAt: ago(144),
    id: "m1",
  };
  const said = {
    ...sent,
    id: "m2",
    direction: "IN" as const,
    author: "CLIENT" as const,
    kind: "TEXT" as const,
    externalId: "x2",
    status: "HANDLED" as const,
    createdAt: ago(72),
  };
  const data = (overrides: MemoryData = {}): MemoryData => ({
    businesses: [business("a", "REPLIED")],
    messages: [sent, said],
    settings: { paused: false },
    ...overrides,
  });
  const view = async (api: ReturnType<typeof setup>["api"]) =>
    (await api.business.get({ id: "a" })).resume;

  it("offers it once and sends the template", async () => {
    const { api, messenger } = setup(data());
    expect(await view(api)).toBe("READY");
    await api.business.resume({ id: "a" });
    expect(messenger.sent).toEqual([
      expect.objectContaining({ template: "impulza_retomar_charla" }),
    ]);
    expect(await view(api)).toBe("USED");
    await expect(api.business.resume({ id: "a" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("until the client writes"),
    });
  });

  it.each([
    [
      "the number opted out",
      { optOuts: [{ phone: "+5491100000001", createdAt: ago(1) }] },
    ],
    [
      "the client wrote today",
      { messages: [sent, { ...said, createdAt: ago(1) }] },
    ],
  ])("is not offered when %s", async (_, overrides) => {
    const { api } = setup(data(overrides));
    expect(await view(api)).toBeNull();
    await expect(api.business.resume({ id: "a" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("says why nothing was sent while paused", async () => {
    const { api } = setup(data({ settings: { paused: true } }));
    await expect(api.business.resume({ id: "a" })).rejects.toMatchObject({
      message: expect.stringContaining("paused"),
    });
  });

  it("says when there is no such business", async () => {
    await expect(
      setup().api.business.resume({ id: "a" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("templates and follow-ups in settings", () => {
  const short = { name: "impulza_presentacion_corta", language: "es_AR" };

  it("lists what is sent and the account's templates", async () => {
    const { api } = setup();
    const overview = await api.templates.get();
    expect(overview.error).toBeNull();
    expect(overview.current.map((c) => [c.purpose, c.name])).toEqual([
      ["FIRST", "impulza_presentacion_zoe"],
      ["FOLLOW_UP", "impulza_seguimiento"],
      ["RESUME", "impulza_retomar_charla"],
    ]);
    expect(overview.available?.map((t) => t.name)).toContain(short.name);
  });

  it("chooses an approved template and goes back to the default", async () => {
    const { api, store } = setup();
    await api.templates.choose({ purpose: "FIRST", template: short });
    expect((await store.getSettings()).templates.FIRST).toMatchObject(short);
    await api.templates.choose({ purpose: "FIRST", template: null });
    expect((await store.getSettings()).templates).toEqual({});
  });

  it("refuses one that is not approved", async () => {
    const { api } = setup();
    await expect(
      api.templates.choose({
        purpose: "FIRST",
        template: { name: "impulza_promo", language: "es_AR" },
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Only approved templates can be chosen.",
    });
  });

  it("has follow-ups off until switched on", async () => {
    const { api } = setup();
    expect((await api.settings.get()).settings.followUpEnabled).toBe(false);
    await api.settings.update({ followUpEnabled: true });
    expect((await api.settings.get()).settings.followUpEnabled).toBe(true);
  });

  // Only a template read from Meta may be chosen.
  it("does not take templates through settings.update", async () => {
    const { api, store } = setup();
    await api.settings.update({
      templates: { FIRST: { ...short, text: "x" } },
    } as never);
    expect((await store.getSettings()).templates).toEqual({});
  });
});

describe("site design", () => {
  const seeded = (preview?: { design?: "BOLD" }) =>
    setup({
      businesses: [business("a", "REPLIED")],
      previews: preview
        ? [
            {
              token: "t1",
              businessId: "a",
              data: { name: "Name a", ...preview } as SiteData,
              createdAt: now,
              expiresAt: new Date(now.getTime() + 86_400_000),
            },
          ]
        : [],
    });

  const designOf = async (api: ReturnType<typeof setup>["api"]) =>
    (await api.business.get({ id: "a" })).design;

  it("picks by category until there is a choice or a preview", async () => {
    const { api } = seeded();
    expect(await designOf(api)).toEqual({
      chosen: null,
      automatic: "EDITORIAL",
      sent: null,
    });
  });

  it("keeps what the client was shown as the automatic one", async () => {
    const { api } = seeded({ design: "BOLD" });
    expect(await designOf(api)).toEqual({
      chosen: null,
      automatic: "BOLD",
      sent: "BOLD",
    });
  });

  it("reads a preview from before there were designs as the classic one", async () => {
    const { api } = seeded({});
    expect(await designOf(api)).toMatchObject({ sent: "CLASSIC" });
  });

  it("stores the owner's choice and goes back to automatic", async () => {
    const { api, store } = seeded({ design: "BOLD" });
    await api.business.setDesign({ id: "a", design: "CLASSIC" });
    expect((await store.getBusiness("a"))?.design).toBe("CLASSIC");
    // The link already sent is not touched.
    expect(await designOf(api)).toEqual({
      chosen: "CLASSIC",
      automatic: "BOLD",
      sent: "BOLD",
    });

    await api.business.setDesign({ id: "a", design: null });
    expect((await store.getBusiness("a"))?.design).toBeUndefined();
  });

  it("refuses a design that does not exist or a business that is not there", async () => {
    const { api } = seeded();
    await expect(
      api.business.setDesign({ id: "a", design: "NEON" as never }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      api.business.setDesign({ id: "x", design: "BOLD" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("templates", () => {
  const draft = {
    name: "nueva",
    language: "es_AR",
    category: "MARKETING" as const,
    body: "Hola {{1}}, soy Zoe.",
    example: "La Espiga",
  };

  it("creates one and lists it for review", async () => {
    const { api } = setup();
    expect(await api.templates.create(draft)).toEqual({ status: "PENDING" });
    const { available } = await api.templates.get();
    expect(available?.find((t) => t.name === "nueva")).toMatchObject({
      status: "PENDING",
      content: { header: "", footer: "" },
    });
  });

  it("edits an approved one", async () => {
    const { api } = setup();
    const before = (await api.templates.get()).available![0];
    await api.templates.edit({
      ...draft,
      id: before.id,
      footer: "Zoe, de Impulza",
    });
    const after = (await api.templates.get()).available![0];
    expect(after.text).toBe("Hola {{1}}, soy Zoe.\n\nZoe, de Impulza");
  });

  it.each([
    ["a name with capitals", { name: "Nueva" }, /lowercase/],
    ["a body without the name", { body: "Hola." }, /\{\{1\}\}/],
    ["a category that is not offered", { category: "AUTHENTICATION" }, /./],
  ])("rejects %s with a sentence for the panel", async (_, patch, message) => {
    const { api } = setup();
    await expect(
      api.templates.create({ ...draft, ...patch } as never),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringMatching(message),
    });
  });

  it("shows why Meta refused one", async () => {
    const { api } = setup();
    await api.templates.create(draft);
    await expect(api.templates.create(draft)).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("Meta refused the template."),
    });
  });
});

describe("templates of a number everyone shares", () => {
  const as = (id: string) =>
    appRouter.createCaller({
      container: createContainer(readEnv({}), {}, { id }),
      isOwner: true,
    });
  const draft = {
    name: "nueva",
    language: "es_AR",
    category: "MARKETING" as const,
    body: "Hola {{1}}, soy Zoe.",
    example: "La Espiga",
  };

  it("are created and edited by the owner only", async () => {
    const guest = as("guest");
    const before = (await guest.templates.get()).available!;
    for (const call of [
      () => guest.templates.create(draft),
      () => guest.templates.edit({ ...draft, id: before[0].id }),
    ]) {
      await expect(call()).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: expect.stringContaining("owner"),
      });
    }
    // Nothing reached the account.
    expect((await guest.templates.get()).available).toEqual(before);
  });

  it("leave Zoe's message and style to the owner", async () => {
    const guest = as("guest");
    expect(await guest.zoe.get()).toMatchObject({ editable: false });
    await expect(
      guest.zoe.update({ replyStyle: "direct" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("are chosen by any user", async () => {
    const guest = as("guest");
    const short = { name: "impulza_presentacion_corta", language: "es_AR" };
    await guest.templates.choose({ purpose: "FIRST", template: short });
    const { current } = await guest.templates.get();
    expect(current[0]).toMatchObject(short);
  });

  it("say who may change them", async () => {
    expect((await as("owner").templates.get()).editable).toBe(true);
    expect((await as("guest").templates.get()).editable).toBe(false);
  });
});

describe("service keys", () => {
  // Development, so the data is in memory: the keys behave the same.
  const env = readEnv({
    NODE_ENV: "development",
    ANTHROPIC_API_KEY: "env-anthropic",
    SECRETS_MASTER_KEY: randomBytes(32).toString("base64"),
  });

  /** A new caller for each request, as the route builds one. */
  function panel(platform = env) {
    const containers = createContainers(platform, {
      secrets: createMemorySecrets(),
    });
    return async () => {
      const container = await containers.get();
      return appRouter.createCaller({ container, isOwner: true });
    };
  }

  const variable = async (api: ReturnType<typeof panel>, name: string) =>
    (await (await api()).settings.get()).services
      .flatMap((s) => [...s.variables, ...s.optional])
      .find((v) => v.name === name);

  it("are saved, replaced and removed, never sent back", async () => {
    const api = panel();
    expect(await variable(api, "ANTHROPIC_API_KEY")).toEqual({
      name: "ANTHROPIC_API_KEY",
      set: true,
      app: { saved: false },
    });

    await (
      await api()
    ).keys.save({
      name: "ANTHROPIC_API_KEY",
      value: "  sk-secret  ",
    });
    expect((await (await api()).settings.get()).keys).toEqual({
      blocked: null,
    });
    expect(await variable(api, "ANTHROPIC_API_KEY")).toEqual({
      name: "ANTHROPIC_API_KEY",
      set: true,
      app: { saved: true },
    });
    const sent = JSON.stringify(await (await api()).settings.get());
    expect(sent).not.toContain("sk-secret");
    expect(sent).not.toContain("env-anthropic");

    await (await api()).keys.remove({ name: "ANTHROPIC_API_KEY" });
    expect(await variable(api, "ANTHROPIC_API_KEY")).toMatchObject({
      app: { saved: false },
    });
  });

  it("are only the ones the app sets", async () => {
    const api = await panel()();
    for (const name of ["DATABASE_URL", "SECRETS_MASTER_KEY", "nothing"]) {
      const input = { name: name as "ANTHROPIC_API_KEY", value: "x" };
      await expect(api.keys.save(input)).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
  });

  it.each([
    ["ANTHROPIC_API_KEY", "  ", "Enter a value"],
    ["ANTHROPIC_API_KEY", "two words", "spaces"],
    ["MERCADOPAGO_ACCESS_TOKEN", "two words", "spaces"],
    ["OWNER_NOTIFICATION_EMAIL", "nobody", "email"],
  ] as const)("validates %s as %j", async (name, value, message) => {
    const api = await panel()();
    await expect(api.keys.save({ name, value })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining(message),
    });
  });

  it("says which ones are still to be set up, until they are saved", async () => {
    // With a Places key it is not demo mode, where nothing is asked for.
    const api = panel({ ...env, googlePlacesApiKey: "env-places" });
    const toSetUp = async () => (await (await api()).settings.get()).toSetUp;

    // The deployment's ANTHROPIC_API_KEY does not count.
    expect(await toSetUp()).toContain("ANTHROPIC_API_KEY");
    await (await api()).keys.save({ name: "ANTHROPIC_API_KEY", value: "sk" });
    expect(await toSetUp()).not.toContain("ANTHROPIC_API_KEY");
    expect(await toSetUp()).toContain("GOOGLE_PLACES_API_KEY");
  });

  it("says why it cannot save", async () => {
    const api = await panel(readEnv({ NODE_ENV: "development" }))();
    const { keys, toSetUp } = await api.settings.get();
    expect(keys.blocked).toContain("master key");
    // Nobody is asked to set up what cannot be saved.
    expect(toSetUp).toEqual([]);
    await expect(
      api.keys.save({ name: "ANTHROPIC_API_KEY", value: "sk" }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      message: expect.stringContaining("master key"),
    });
  });

  it("lists the same services to the owner and to a guest", async () => {
    const containers = createContainers(env, {
      secrets: createMemorySecrets(),
    });
    const names = async (userId: string) => {
      const container = await containers.get(userId);
      const api = appRouter.createCaller({ container, isOwner: true });
      return (await api.settings.get()).services.map((s) => s.name);
    };

    expect(await names("owner")).toEqual(await names("guest"));
    expect(await names("guest")).toEqual([
      "Google Places",
      "Zoe's replies",
      "Mercado Pago",
      "Email alerts (Resend)",
    ]);
  });
});

describe("without the keys something needs", () => {
  /** A live app, so no fake stands in, with only these variables. */
  function bare(
    variables: Record<string, string> = {},
    data: MemoryData = {
      businesses: [{ ...business("a", "CONTACTED"), handoff: false }],
    },
  ) {
    const store = createMemoryStore(data);
    const container = createContainer(
      readEnv({ NODE_ENV: "production", ...variables }),
      { store },
      { db: null },
    );
    return {
      api: appRouter.createCaller({ container, isOwner: true }),
      store,
    };
  }
  type Api = ReturnType<typeof bare>["api"];
  const content = {
    category: "MARKETING" as const,
    body: "Hola {{1}}",
    example: "Flores",
  };

  it("says what is missing", async () => {
    const { missing } = await bare().api.settings.get();
    expect(missing.search).toEqual(["GOOGLE_PLACES_API_KEY"]);
    expect(missing.reply).toEqual(["ANTHROPIC_API_KEY"]);
  });

  it("refuses a search, saying what to add and where", async () => {
    await expect(bare().api.run.findNow()).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      message:
        "Searching businesses is off: add Google Places API key in Settings > Services.",
    });
  });

  // Nothing to add in the app: WhatsApp is the deployment's.
  it.each([
    ["the daily run", "Sending messages", (api: Api) => api.run.dailyNow()],
    [
      "a reply",
      "Sending messages",
      (api: Api) => api.business.reply({ id: "a", body: "hola" }),
    ],
    [
      "resuming a chat",
      "Sending messages",
      (api: Api) => api.business.resume({ id: "a" }),
    ],
    [
      "turning outreach on",
      "Sending messages",
      (api: Api) => api.settings.update({ paused: false }),
    ],
    [
      "turning follow-ups on",
      "Sending messages",
      (api: Api) => api.settings.update({ followUpEnabled: true }),
    ],
    [
      "choosing a template",
      "Templates",
      (api: Api) =>
        api.templates.choose({
          purpose: "FIRST",
          template: { name: "hola", language: "es_AR" },
        }),
    ],
    [
      "creating a template",
      "Templates",
      (api: Api) =>
        api.templates.create({ ...content, name: "hola", language: "es_AR" }),
    ],
    [
      "editing a template",
      "Templates",
      (api: Api) => api.templates.edit({ ...content, id: "1" }),
    ],
  ])("refuses %s without WhatsApp", async (_, off, call) => {
    await expect(call(bare().api)).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      message: expect.stringMatching(
        new RegExp(`^${off}.*: WhatsApp is not set up in this deployment\\.$`),
      ),
    });
  });

  it("does not take over a chat for a reply it cannot send", async () => {
    const { api, store } = bare();
    await api.business.reply({ id: "a", body: "hola" }).catch(() => {});
    expect((await store.getBusiness("a"))?.handoff).toBe(false);
  });

  it("keeps what needs no key: pausing, and dropping a template choice", async () => {
    const { api, store } = bare();
    await api.settings.update({ paused: true, followUpEnabled: false });
    await api.settings.update({ dailyCap: 5, aiProvider: "openai" });
    await api.templates.choose({ purpose: "FIRST", template: null });
    expect((await store.getSettings()).dailyCap).toBe(5);
  });
});

describe("zoe", () => {
  it("starts with our message and the balanced style", async () => {
    const { api } = setup();
    expect(await api.zoe.get()).toEqual({
      quoteMessage: SERVICE_QUOTE_REPLY,
      defaultMessage: SERVICE_QUOTE_REPLY,
      replyStyle: "balanced",
      editable: true,
    });
  });

  it("keeps the owner's message and style", async () => {
    const { api, store } = setup();
    await api.zoe.update({
      quoteMessage: "  Eso va aparte. ",
      replyStyle: "direct",
    });
    expect(await api.zoe.get()).toMatchObject({
      quoteMessage: "Eso va aparte.",
      replyStyle: "direct",
    });
    // Our own text is not stored, so a later change to it applies.
    await api.zoe.update({ quoteMessage: SERVICE_QUOTE_REPLY });
    expect((await store.getSettings()).quoteMessage).toBeNull();
    await api.zoe.update({ quoteMessage: "Otro." });
    await api.zoe.update({ quoteMessage: null });
    expect((await store.getSettings()).quoteMessage).toBeNull();
  });

  it.each(["", "   ", "a".repeat(601)])(
    "rejects a message of %j",
    async (quoteMessage) => {
      const { api } = setup();
      await expect(api.zoe.update({ quoteMessage })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    },
  );

  it("cannot be changed through the general settings", async () => {
    const { api, store } = setup();
    await api.settings.update({
      quoteMessage: "x",
    } as Parameters<typeof api.settings.update>[0]);
    expect((await store.getSettings()).quoteMessage).toBeNull();
  });
});

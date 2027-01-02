import { describe, expect, it, vi } from "vitest";
import {
  createFakeAuditor,
  createFakeMessenger,
  createFakePlaces,
  type SentMessage,
} from "@/src/adapters/memory/fakes";
import type { MemoryData } from "@/src/adapters/memory/store";
import { runDaily } from "@/src/application/dailyRun";
import { createPlaceDirectory } from "@/src/application/placeDirectory";
import {
  business,
  hoursAgo,
  message,
  outreach,
} from "@/src/application/testFixtures";
import type { SearchTarget } from "@/src/domain/types";
import type { SiteAuditor } from "@/src/ports/auditor";
import type { SendResult } from "@/src/ports/messenger";
import type { PlaceSummary } from "@/src/ports/places";

const target = (
  category: string,
  overrides: Partial<SearchTarget> = {},
): SearchTarget => ({
  id: category,
  category,
  zone: "Palermo",
  active: true,
  lastRunAt: null,
  zonePlaceId: null,
  radiusKm: null,
  ...overrides,
});

/** Phone of the nth place of a category. */
const phone = (category: string, n: number) =>
  `11 2${String(category.charCodeAt(0)).padStart(3, "0")}-${String(n).padStart(4, "0")}`;
const e164 = (category: string, n: number) =>
  `+549${phone(category, n).replace(/\D/g, "")}`;

const place = (
  category: string,
  n: number,
  overrides: Partial<PlaceSummary> = {},
): PlaceSummary => ({
  placeId: `${category}-${n}`,
  name: `${category} ${n}`,
  phone: phone(category, n),
  website: null,
  address: null,
  ...overrides,
});

const places = (category: string, count: number) =>
  Array.from({ length: count }, (_, i) => place(category, i + 1));

interface Options {
  data?: MemoryData;
  results?: Record<string, PlaceSummary[]>;
  known?: PlaceSummary[];
  auditor?: SiteAuditor;
  respond?: (sent: SentMessage) => SendResult | Promise<SendResult>;
}

function setup({
  data = {},
  results = {},
  known = [],
  auditor,
  respond,
}: Options = {}) {
  const deps = outreach(data, createFakeMessenger(respond));
  const search = vi.fn((category: string) => results[category] ?? []);
  const fake = createFakePlaces(search, known);
  return {
    ...deps,
    search,
    places: fake,
    directory: createPlaceDirectory(fake, deps.clock),
    auditor: auditor ?? createFakeAuditor(),
  };
}

const states = async (deps: ReturnType<typeof setup>) =>
  Object.fromEntries(
    (await deps.store.listBusinesses()).map((b) => [b.placeId, b.state]),
  );

const ok = (): SendResult => ({
  ok: true,
  externalId: `wamid.${crypto.randomUUID()}`,
});

describe("runDaily", () => {
  it("does nothing while paused", async () => {
    const deps = setup({
      data: { targets: [target("bakery")], settings: { paused: true } },
      results: { bakery: places("bakery", 3) },
    });
    expect(await runDaily(deps)).toEqual({
      contacted: 0,
      unreachable: 0,
      reason: "PAUSED",
    });
    expect(deps.search).not.toHaveBeenCalled();
    expect(deps.messenger.sent).toEqual([]);
  });

  it("contacts found businesses and marks them CONTACTED", async () => {
    const deps = setup({
      data: { targets: [target("bakery")] },
      results: { bakery: places("bakery", 2) },
    });
    expect(await runDaily(deps)).toEqual({
      contacted: 2,
      unreachable: 0,
      reason: "QUEUE_EXHAUSTED",
    });
    expect(deps.messenger.sent[0]).toEqual({
      to: e164("bakery", 1),
      kind: "TEMPLATE",
      template: "impulza_presentacion_zoe",
      params: ["bakery 1"],
    });
    for (const b of await deps.store.listBusinesses()) {
      expect(b.state).toBe("CONTACTED");
      expect(b.contactedAt).toEqual(deps.clock.now());
    }
  });

  it("contacts businesses already waiting before searching", async () => {
    const waiting = business("w", { placeId: "bakery-9" });
    const deps = setup({
      data: {
        businesses: [waiting],
        targets: [target("bakery")],
        settings: { dailyCap: 1 },
      },
      known: [place("bakery", 9)],
    });
    expect(await runDaily(deps)).toMatchObject({
      contacted: 1,
      reason: "CAP_REACHED",
    });
    expect(deps.messenger.sent[0].to).toBe(waiting.phone);
    expect(deps.search).not.toHaveBeenCalled();
  });

  it("moves on to the next target until the cap", async () => {
    const deps = setup({
      data: {
        targets: [
          target("bakery", { lastRunAt: hoursAgo(48) }),
          target("gym", { lastRunAt: hoursAgo(24) }),
          target("vet", { lastRunAt: hoursAgo(1) }),
        ],
      },
      results: {
        bakery: places("bakery", 6),
        gym: places("gym", 6),
        vet: places("vet", 6),
      },
    });
    expect(await runDaily(deps)).toMatchObject({
      contacted: 10,
      reason: "CAP_REACHED",
    });
    expect(deps.search.mock.calls.map(([category]) => category)).toEqual([
      "bakery",
      "gym",
    ]);
  });

  it("tries each active target only once", async () => {
    const deps = setup({
      data: { targets: [target("bakery"), target("gym", { active: false })] },
      results: { bakery: places("bakery", 3), gym: places("gym", 3) },
    });
    expect(await runDaily(deps)).toMatchObject({
      contacted: 3,
      reason: "QUEUE_EXHAUSTED",
    });
    expect(deps.search).toHaveBeenCalledTimes(1);
  });

  it("counts only today's first messages against the cap", async () => {
    const deps = setup({
      data: {
        targets: [target("bakery")],
        settings: { dailyCap: 3 },
        messages: [
          // 2026-12-26 23:00 in Argentina.
          message("old", { createdAt: new Date("2026-12-27T02:00:00Z") }),
          message("failed", { status: "FAILED" }),
          message("reply", { kind: "TEXT" }),
          message("today", { status: "SENT" }),
          message("unknown", { status: "SENDING" }),
        ],
      },
      results: { bakery: places("bakery", 5) },
    });
    expect(await runDaily(deps)).toMatchObject({ contacted: 1 });
    expect(await runDaily(deps)).toEqual({
      contacted: 0,
      unreachable: 0,
      reason: "CAP_REACHED",
    });
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it("replaces unreachable numbers until the cap is contacted", async () => {
    const bad = new Set([e164("bakery", 1), e164("bakery", 2)]);
    const deps = setup({
      data: { targets: [target("bakery"), target("gym")] },
      results: { bakery: places("bakery", 10), gym: places("gym", 10) },
      respond: (sent) =>
        bad.has(sent.to) ? { ok: false, reason: "NOT_ON_WHATSAPP" } : ok(),
    });
    expect(await runDaily(deps)).toEqual({
      contacted: 10,
      unreachable: 2,
      reason: "CAP_REACHED",
    });
    expect((await states(deps))["bakery-1"]).toBe("UNREACHABLE");
  });

  it("redirects every send of a test run", async () => {
    const deps = setup({
      data: {
        targets: [target("bakery")],
        settings: { testRecipient: "+5491100000000" },
      },
      results: { bakery: places("bakery", 3) },
    });
    await runDaily(deps);
    expect(deps.messenger.sent.map((s) => s.to)).toEqual(
      Array(3).fill("+5491100000000"),
    );
  });

  it("does not call a business unreachable for a bad test number", async () => {
    const deps = setup({
      data: {
        targets: [target("bakery")],
        settings: { testRecipient: "+5491100000000" },
      },
      results: { bakery: places("bakery", 2) },
      respond: () => ({ ok: false, reason: "NOT_ON_WHATSAPP" }),
    });
    expect(await runDaily(deps)).toMatchObject({ unreachable: 0 });
    expect(Object.values(await states(deps))).toEqual(["NEW", "NEW"]);
  });

  it("never messages an opted-out number", async () => {
    const waiting = business("w", { placeId: "bakery-1" });
    const deps = setup({
      data: {
        businesses: [waiting],
        optOuts: [
          { phone: waiting.phone!, createdAt: hoursAgo(1) },
          { phone: e164("bakery", 2), createdAt: hoursAgo(1) },
        ],
        targets: [target("bakery")],
      },
      known: [place("bakery", 1)],
      results: { bakery: [place("bakery", 2)] },
    });
    expect(await runDaily(deps)).toMatchObject({ contacted: 0 });
    expect(deps.messenger.sent).toEqual([]);
    expect(await states(deps)).toEqual({ "bakery-1": "OPTED_OUT" });
  });

  it("never resends after a run died mid-send", async () => {
    const deps = setup({
      data: {
        businesses: [
          business("sending", { placeId: "bakery-1" }),
          business("sent", { placeId: "bakery-2", phone: "+5491100000002" }),
        ],
        messages: [
          message("sending", {
            status: "SENDING",
            externalId: "claim:sending",
          }),
          message("sent", { createdAt: hoursAgo(2) }),
        ],
      },
      known: places("bakery", 2),
    });
    await runDaily(deps);
    await runDaily(deps);

    expect(deps.messenger.sent).toEqual([]);
    // What is known to have left is recorded; the unknown one is left alone.
    expect(await deps.store.getBusiness("sent")).toMatchObject({
      state: "CONTACTED",
      contactedAt: hoursAgo(2),
    });
    expect((await deps.store.getBusiness("sending"))?.state).toBe("NEW");
  });

  it("leaves a business the owner took over", async () => {
    const deps = setup({
      data: {
        businesses: [business("w", { placeId: "bakery-1", handoff: true })],
      },
      known: [place("bakery", 1)],
    });
    await runDaily(deps);
    expect(deps.messenger.sent).toEqual([]);
  });

  it("keeps the audit findings out of the message, but stored", async () => {
    const deps = setup({
      data: { targets: [target("bakery")] },
      results: {
        bakery: [place("bakery", 1, { website: "https://a.com.ar" })],
      },
      auditor: createFakeAuditor(() => ({
        score: 20,
        findings: ["No usa HTTPS"],
      })),
    });
    await runDaily(deps);
    expect(deps.messenger.sent[0]).toMatchObject({ params: ["bakery 1"] });
    const [contacted] = await deps.store.listBusinesses();
    expect((await deps.store.getAudit(contacted.id))?.findings).toEqual([
      "No usa HTTPS",
    ]);
  });

  it("marks a redesign without findings as LOST and sends nothing", async () => {
    const deps = setup({
      data: {
        businesses: [
          business("audited", {
            placeId: "bakery-1",
            offer: "REDESIGN",
          }),
        ],
        audits: [
          {
            businessId: "audited",
            score: 99,
            findings: [],
            createdAt: hoursAgo(1),
          },
        ],
        targets: [target("bakery")],
      },
      known: [place("bakery", 1, { website: "https://a.com.ar" })],
      results: {
        bakery: [place("bakery", 2, { website: "https://b.com.ar" })],
      },
      auditor: createFakeAuditor(() => ({ score: 99, findings: [] })),
    });
    await runDaily(deps);
    expect(deps.messenger.sent).toEqual([]);
    expect(await states(deps)).toEqual({
      "bakery-1": "LOST",
      "bakery-2": "LOST",
    });
  });

  it("retries a failed audit and never sends without a finding", async () => {
    let broken = true;
    const auditor: SiteAuditor = {
      async audit() {
        if (broken) throw new Error("PageSpeed down");
        return { score: 10, findings: ["No usa HTTPS"] };
      },
    };
    const deps = setup({
      data: {
        businesses: [
          business("w", { placeId: "bakery-1", offer: "REDESIGN" }),
        ],
      },
      known: [place("bakery", 1, { website: "https://a.com.ar" })],
      auditor,
    });
    expect(await runDaily(deps)).toMatchObject({ contacted: 0 });
    expect(deps.messenger.sent).toEqual([]);
    expect((await states(deps))["bakery-1"]).toBe("NEW");

    broken = false;
    expect(await runDaily(deps)).toMatchObject({ contacted: 1 });
  });

  it("stops after three refused sends in a row", async () => {
    const deps = setup({
      data: { targets: [target("bakery")] },
      results: { bakery: places("bakery", 8) },
      respond: () => ({ ok: false, reason: "REJECTED" }),
    });
    expect(await runDaily(deps)).toEqual({
      contacted: 0,
      unreachable: 0,
      reason: "SEND_FAILED",
    });
    expect(deps.messenger.sent).toHaveLength(3);
  });

  it("stops when paused in the middle of a run", async () => {
    const deps = setup({
      data: { targets: [target("bakery")] },
      results: { bakery: places("bakery", 5) },
      respond: async () => {
        await deps.store.updateSettings({ paused: true });
        return ok();
      },
    });
    expect(await runDaily(deps)).toMatchObject({
      contacted: 1,
      reason: "PAUSED",
    });
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it("shares one run between overlapping calls", async () => {
    const deps = setup({
      data: { targets: [target("bakery")], settings: { dailyCap: 3 } },
      results: { bakery: places("bakery", 8) },
    });
    await Promise.all([runDaily(deps), runDaily(deps)]);
    expect(deps.messenger.sent).toHaveLength(3);
    expect(await runDaily(deps)).toMatchObject({ reason: "CAP_REACHED" });
  });

  it("carries on when one search fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const deps = setup({
      data: { targets: [target("bakery"), target("gym")] },
      results: { gym: places("gym", 2) },
    });
    deps.search.mockImplementationOnce(() => {
      throw new Error("Places down");
    });
    expect(await runDaily(deps)).toMatchObject({ contacted: 2 });
    vi.restoreAllMocks();
  });
});

describe("follow-ups in the daily run", () => {
  const days = (n: number) => hoursAgo(n * 24);
  /** Sent the first message `ago` days back and never heard from. */
  const silent = (id: string, ago: number) => ({
    business: business(id, {
      placeId: `silent-${id}`,
      state: "CONTACTED",
      contactedAt: days(ago),
    }),
    message: message(id, { createdAt: days(ago) }),
    place: place("bakery", 1, { placeId: `silent-${id}`, name: `Name ${id}` }),
  });
  const silentOnes = (
    entries: ReturnType<typeof silent>[],
    options: Options = {},
  ) =>
    setup({
      ...options,
      known: [...entries.map((e) => e.place), ...(options.known ?? [])],
      data: {
        businesses: entries.map((e) => e.business),
        messages: entries.map((e) => e.message),
        ...options.data,
        settings: { followUpEnabled: true, ...options.data?.settings },
      },
    });
  const sentTemplates = (deps: ReturnType<typeof setup>) =>
    deps.messenger.sent.map((s) => s.kind === "TEMPLATE" && s.template);

  it("sends none unless switched on", async () => {
    const deps = silentOnes([silent("1", 5)], {
      data: { settings: { followUpEnabled: false } },
    });
    expect(await runDaily(deps)).toEqual({
      contacted: 0,
      unreachable: 0,
      reason: "QUEUE_EXHAUSTED",
    });
    expect(deps.messenger.sent).toEqual([]);
  });

  it("follows up the silent ones, then contacts new ones", async () => {
    const deps = silentOnes([silent("1", 5), silent("2", 2)], {
      data: { targets: [target("bakery")] },
      results: { bakery: places("bakery", 1) },
    });
    expect(await runDaily(deps)).toEqual({
      contacted: 1,
      unreachable: 0,
      followedUp: 1,
      reason: "QUEUE_EXHAUSTED",
    });
    expect(sentTemplates(deps)).toEqual([
      "impulza_seguimiento",
      "impulza_presentacion_zoe",
    ]);
    expect(deps.messenger.sent[0]).toMatchObject({ params: ["Name 1"] });
    // It was already contacted: nothing about it changes.
    expect((await deps.store.getBusiness("1"))?.contactedAt).toEqual(days(5));

    await runDaily(deps);
    expect(deps.messenger.sent).toHaveLength(2);
  });

  it("takes half the daily cap at most, the longest waiting first", async () => {
    const deps = silentOnes(
      [silent("1", 5), silent("2", 9), silent("3", 7)],
      {
        data: { settings: { dailyCap: 4 }, targets: [target("bakery")] },
        results: { bakery: places("bakery", 5) },
      },
    );
    expect(await runDaily(deps)).toMatchObject({
      followedUp: 2,
      contacted: 2,
      reason: "CAP_REACHED",
    });
    expect(
      deps.messenger.sent.slice(0, 2).map((s) => s.kind === "TEMPLATE" && s.params[0]),
    ).toEqual(["Name 2", "Name 3"]);
    expect(deps.messenger.sent).toHaveLength(4);

    // A second run the same day adds nothing.
    await runDaily(deps);
    expect(deps.messenger.sent).toHaveLength(4);
  });

  it("never goes over the daily cap", async () => {
    const deps = silentOnes([silent("1", 5)], {
      data: {
        settings: { dailyCap: 2 },
        messages: [
          silent("1", 5).message,
          message("x"),
          message("y"),
        ],
      },
    });
    expect(await runDaily(deps)).toMatchObject({ reason: "CAP_REACHED" });
    expect(deps.messenger.sent).toEqual([]);
  });

  // Each lookup is billed.
  it("looks up no more names than it can write to", async () => {
    const entries = [silent("1", 5), silent("2", 6), silent("3", 7)];
    const deps = silentOnes(entries, {
      data: { settings: { dailyCap: 2 } },
    });
    const details = vi.spyOn(deps.places, "details");
    deps.directory = createPlaceDirectory(deps.places, deps.clock);
    await runDaily(deps);
    expect(details).toHaveBeenCalledTimes(1);
  });

  it("passes over one whose name is not available", async () => {
    const deps = silentOnes([silent("1", 9), silent("2", 5)], {
      data: { settings: { dailyCap: 2 } },
    });
    const listed = silent("2", 5).place;
    deps.directory = createPlaceDirectory(
      createFakePlaces(undefined, [listed]),
      deps.clock,
    );
    expect(await runDaily(deps)).toMatchObject({ followedUp: 1 });
    expect(deps.messenger.sent[0]).toMatchObject({ params: ["Name 2"] });
  });

  it("stops following up after three refusals and still contacts", async () => {
    const deps = silentOnes(
      [silent("1", 5), silent("2", 6), silent("3", 7), silent("4", 8)],
      {
        data: { targets: [target("bakery")] },
        results: { bakery: places("bakery", 1) },
        respond: (sent) =>
          sent.kind === "TEMPLATE" && sent.template === "impulza_seguimiento"
            ? { ok: false, reason: "REJECTED" }
            : ok(),
      },
    );
    expect(await runDaily(deps)).toEqual({
      contacted: 1,
      unreachable: 0,
      followUpsFailed: true,
      reason: "QUEUE_EXHAUSTED",
    });
    expect(deps.messenger.sent).toHaveLength(4);
  });

  // The first message did reach it, so it stays contacted.
  it("leaves a business as it is when the follow-up is refused", async () => {
    const deps = silentOnes([silent("1", 5)], {
      respond: () => ({ ok: false, reason: "NOT_ON_WHATSAPP" }),
    });
    await runDaily(deps);
    expect((await deps.store.getBusiness("1"))?.state).toBe("CONTACTED");
  });

  it("marks one that opted out meanwhile", async () => {
    const deps = silentOnes([silent("1", 5)], {
      data: {
        optOuts: [{ phone: "+5491123456789", createdAt: hoursAgo(1) }],
      },
    });
    await runDaily(deps);
    expect(deps.messenger.sent).toEqual([]);
    expect((await deps.store.getBusiness("1"))?.state).toBe("OPTED_OUT");
  });
});

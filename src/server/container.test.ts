import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createFakeMessenger,
  createFakePlaces,
  fixedClock,
} from "@/src/adapters/memory/fakes";
import { createFakePayments } from "@/src/adapters/memory/payments";
import { createFakeSalesAi } from "@/src/adapters/memory/salesAi";
import { createMemoryStore } from "@/src/adapters/memory/store";
import { linkOwner } from "@/src/adapters/prisma/owner";
import { createPrismaStore } from "@/src/adapters/prisma/store";
import { handleReply } from "@/src/application/handleReply";
import {
  business,
  hoursAgo,
  inbound,
  NOW,
} from "@/src/application/testFixtures";
import { NotConfiguredError } from "@/src/ports/errors";
import { createContainer, getContainer } from "@/src/server/container";
import { DEFAULT_SETTINGS } from "@/src/ports/store";
import { configuredServices, readEnv } from "@/src/server/env";

vi.mock("@/src/adapters/prisma/owner", () => ({ linkOwner: vi.fn() }));
// The real store, watched: whose data it serves shows in its arguments.
vi.mock("@/src/adapters/prisma/store", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/src/adapters/prisma/store")>();
  return { createPrismaStore: vi.fn(actual.createPrismaStore) };
});

const production = readEnv({ NODE_ENV: "production" });
const TEMPLATE = { name: "presentacion", language: "es_AR" };
const development = readEnv({ NODE_ENV: "development" });

describe("createContainer in production", () => {
  it("rejects a search without GOOGLE_PLACES_API_KEY", async () => {
    const { places } = createContainer(production);
    await expect(places.search("bakery", "Palermo")).rejects.toThrow(
      NotConfiguredError,
    );
    await expect(places.details("x")).rejects.toThrow(NotConfiguredError);
  });

  it("never uses a fake auditor or the memory store", async () => {
    const container = createContainer(production);
    await expect(container.auditor.audit("https://x.com")).rejects.toThrow(
      NotConfiguredError,
    );
    await expect(container.store.getSettings()).rejects.toThrow(
      NotConfiguredError,
    );
    expect(container.demo).toBe(false);
  });
});

describe("createContainer in development without credentials", () => {
  it("runs in demo mode with seeded data and fakes", async () => {
    const container = createContainer(development);
    expect(container.demo).toBe(true);
    expect((await container.store.listBusinesses()).length).toBeGreaterThan(0);
    const [first] = await container.store.listBusinesses();
    expect((await container.directory.get(first.placeId))?.name).toBeTruthy();
    expect((await container.places.search("bakery", "Palermo")).length).toBe(6);
  });

  it("does not seed sample data when Places is real", async () => {
    const container = createContainer(
      readEnv({ NODE_ENV: "development", GOOGLE_PLACES_API_KEY: "key" }),
    );
    expect(container.demo).toBe(false);
    expect(await container.store.listBusinesses()).toEqual([]);
  });
});

describe("createContainer with a database", () => {
  // Nothing listens on port 1: a query proves which store is in use.
  const DATABASE_URL = "postgresql://user:password@127.0.0.1:1/db";

  it.each(["development", "production"])(
    "keeps data in the database in %s",
    async (NODE_ENV) => {
      const container = createContainer(readEnv({ NODE_ENV, DATABASE_URL }));
      const failure = await container.store.getSettings().catch((e) => e);
      expect(failure).toBeInstanceOf(Error);
      expect(failure).not.toBeInstanceOf(NotConfiguredError);
      expect(container.demo).toBe(false);
    },
  );

  it("never stores invented businesses", async () => {
    const { places } = createContainer(
      readEnv({ NODE_ENV: "development", DATABASE_URL }),
    );
    await expect(places.search("bakery", "Palermo")).rejects.toThrow(
      NotConfiguredError,
    );
  });

  it("never pretends to message a real business", async () => {
    const container = createContainer(
      readEnv({
        NODE_ENV: "development",
        DATABASE_URL,
        GOOGLE_PLACES_API_KEY: "key",
      }),
    );
    await expect(
      container.messenger.sendTemplate("+5491123456789", TEMPLATE, ["a"]),
    ).rejects.toThrow(NotConfiguredError);
    expect(container.canSimulateReply).toBe(false);
  });
});

describe("messenger", () => {
  afterEach(() => vi.unstubAllGlobals());

  const whatsapp = {
    WHATSAPP_TOKEN: "token",
    WHATSAPP_PHONE_NUMBER_ID: "123",
  };

  const template = { name: "presentacion", language: "es_AR" };

  async function sendWith(source: Record<string, string>) {
    const fetchFn = vi.fn(async () =>
      Response.json({ messages: [{ id: "wamid.real" }] }),
    );
    vi.stubGlobal("fetch", fetchFn);
    const { messenger } = createContainer(readEnv(source));
    const result = await messenger.sendTemplate("+5491123456789", template, [
      "a",
    ]);
    return { fetchFn, result };
  }

  it("fails loudly in production without WhatsApp", async () => {
    await expect(
      createContainer(production).messenger.sendText("+549", "x"),
    ).rejects.toThrow(NotConfiguredError);
  });

  it("uses WhatsApp with real places", async () => {
    const { fetchFn, result } = await sendWith({
      ...whatsapp,
      NODE_ENV: "development",
      DATABASE_URL: "postgres://x",
      GOOGLE_PLACES_API_KEY: "key",
    });
    expect(result).toEqual({ ok: true, externalId: "wamid.real" });
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(init.body)).toContain('"name":"presentacion"');
    expect(String(init.body)).toContain('"code":"es_AR"');
  });

  it.each([
    [{}, "impulza_presentacion_zoe"],
    [{ WHATSAPP_TEMPLATE_NAME: "mi_plantilla" }, "mi_plantilla"],
  ])("sends first messages with the template of %j", async (extra, name) => {
    const { templates } = createContainer(
      readEnv({ NODE_ENV: "development", ...extra }),
    );
    expect(await templates.forSending(DEFAULT_SETTINGS, "FIRST")).toMatchObject(
      { name },
    );
  });

  it.each([
    ["in demo mode", {}],
    ["while places are invented", { DATABASE_URL: "postgres://x" }],
  ])("never messages a number %s", async (_, extra) => {
    const { fetchFn, result } = await sendWith({
      ...whatsapp,
      ...extra,
      NODE_ENV: "development",
    });
    expect(result.ok).toBe(true);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("is a fake in development without WhatsApp", async () => {
    const { fetchFn } = await sendWith({
      NODE_ENV: "development",
      GOOGLE_PLACES_API_KEY: "key",
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("getContainer", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns the same instance on every call", async () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(await getContainer()).toBe(await getContainer());
  });
});

describe("env", () => {
  it("treats empty variables as unset", () => {
    expect(readEnv({ GOOGLE_PLACES_API_KEY: " " }).googlePlacesApiKey).toBe(
      undefined,
    );
  });

  it("lists which services are configured without their values", () => {
    const services = configuredServices(
      readEnv({ GOOGLE_PLACES_API_KEY: "secret-value" }),
    );
    expect(services).toContainEqual(
      expect.objectContaining({ name: "Google Places", configured: true }),
    );
    expect(services).toContainEqual(
      expect.objectContaining({
        name: "Mercado Pago",
        configured: false,
      }),
    );
    expect(JSON.stringify(services)).not.toContain("secret-value");
  });

  it("lists only what a user can set", () => {
    const services = configuredServices(readEnv({}));
    expect(services.map((service) => service.name)).toEqual([
      "Google Places",
      "Zoe's replies",
      "Mercado Pago",
      "Email alerts (Resend)",
    ]);
    for (const service of services) {
      expect(service.variables.every((variable) => variable.app)).toBe(true);
    }
  });

  it("says what each service lets the user do", () => {
    expect(
      configuredServices(readEnv({})).map((service) => service.enables),
    ).toEqual([
      "Find businesses",
      "Answer clients",
      "Take payments",
      "Hear when a chat needs you",
    ]);
  });

  // The Places key covers it.
  it("asks for no PageSpeed key", () => {
    const names = configuredServices(readEnv({}))
      .flatMap((service) => [...service.variables, ...service.optional])
      .map((variable) => variable.name);
    expect(names).toContain("GOOGLE_PLACES_API_KEY");
    expect(names).not.toContain("GOOGLE_PAGESPEED_API_KEY");
  });

  it.each(["GOOGLE_PAGESPEED_API_KEY", "GOOGLE_PLACES_API_KEY"])(
    "still audits with %s",
    async (name) => {
      const fetchFn = vi.fn<typeof fetch>(async () =>
        Response.json({}, { status: 400 }),
      );
      vi.stubGlobal("fetch", fetchFn);
      const { auditor } = createContainer(
        readEnv({ NODE_ENV: "production", [name]: "audit-key" }),
        { store: createMemoryStore() },
      );

      await auditor.audit("https://example.com").catch(() => {});

      expect(String(fetchFn.mock.calls[0][0])).toContain("key=audit-key");
      vi.unstubAllGlobals();
    },
  );

  it.each([
    ["anthropic", "ANTHROPIC_API_KEY"],
    ["openai", "OPENAI_API_KEY"],
    ["google", "GOOGLE_GENERATIVE_AI_API_KEY"],
  ] as const)("asks only for the key of %s once chosen", (provider, name) => {
    const ai = (variables: Record<string, string>) =>
      configuredServices(readEnv(variables), new Map(), provider).find(
        (service) => service.name === "Zoe's replies",
      );

    expect(ai({ [name]: "secret" })).toMatchObject({
      provider,
      configured: true,
      optional: [],
    });
    expect(ai({})?.variables).toEqual([
      { name, set: false, app: { saved: false } },
    ]);
    expect(ai({})?.configured).toBe(false);
  });

  // One number for everyone, set in the deployment like sign-in.
  it("says nothing of WhatsApp", () => {
    const services = configuredServices(
      readEnv({
        WHATSAPP_TOKEN: "secret",
        WHATSAPP_PHONE_NUMBER_ID: "1",
        WHATSAPP_TEMPLATE_NAME: "mine",
      }),
    );
    expect(JSON.stringify(services)).not.toMatch(/whatsapp/i);
  });

  it("names the variables each service needs and which are set", () => {
    const services = configuredServices(
      readEnv({ MERCADOPAGO_ACCESS_TOKEN: "secret-token" }),
    );
    const payments = services.find((s) => s.name === "Mercado Pago")!;
    const app = { saved: false };
    expect(payments.variables).toEqual([
      { name: "MERCADOPAGO_ACCESS_TOKEN", set: true, app },
      { name: "MERCADOPAGO_WEBHOOK_SECRET", set: false, app },
    ]);
    for (const service of services) {
      expect(service.purpose).not.toBe("");
      expect(service.variables.length).toBeGreaterThan(0);
    }
    expect(JSON.stringify(services)).not.toContain("secret-token");
  });
});

describe("sales and delivery services in production", () => {
  it("fails loudly without them and allows no simulation", async () => {
    const container = createContainer(production);
    await expect(container.ai.classify("hola")).rejects.toThrow(
      NotConfiguredError,
    );
    await expect(
      container.payments.createCheckout({ id: "o", amountArs: 1, title: "t" }),
    ).rejects.toThrow(NotConfiguredError);
    await expect(container.files.get("x")).rejects.toThrow(NotConfiguredError);
    await expect(container.jobs.inboundMessage("b", "m")).rejects.toThrow(
      NotConfiguredError,
    );
    await expect(container.jobs.deliverOrder("o")).rejects.toThrow(
      NotConfiguredError,
    );
    expect(container.simulatedPayments).toBeNull();
    expect(container.canSimulateReply).toBe(false);
  });
});

describe("sales and delivery services in development", () => {
  it("fakes the services without credentials and allows simulation", async () => {
    const container = createContainer(development);
    expect(await container.ai.classify("hola")).toBe("OTHER");
    expect(container.simulatedPayments).not.toBeNull();
    expect(container.canSimulateReply).toBe(true);
  });

  it("runs jobs inline", async () => {
    const container = createContainer(development);
    await container.store.updateSettings({ paused: false });
    const [business] = await container.store.listBusinesses({
      state: "CONTACTED",
    });
    const message = await container.store.insertMessage({
      businessId: business.id,
      direction: "IN",
      author: "CLIENT",
      kind: "TEXT",
      body: "Hola",
      externalId: "in-1",
      status: "RECEIVED",
      createdAt: new Date(),
    });
    await container.jobs.inboundMessage(business.id, message!.id);
    expect((await container.store.getMessage(message!.id))?.status).toBe(
      "HANDLED",
    );
  });

  it("uses real payments, with no simulation, when there is a token", () => {
    const container = createContainer(
      readEnv({ NODE_ENV: "development", MERCADOPAGO_ACCESS_TOKEN: "t" }),
    );
    expect(container.simulatedPayments).toBeNull();
  });

  it("passes the configured payer email to Mercado Pago", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () =>
      Response.json({ id: "ORD01", checkout_url: "https://mp" }),
    );
    vi.stubGlobal("fetch", fetchFn);
    try {
      const container = createContainer(
        readEnv({
          NODE_ENV: "development",
          MERCADOPAGO_ACCESS_TOKEN: "t",
          MERCADOPAGO_PAYER_EMAIL: "buyer@testuser.com",
        }),
      );
      await container.payments.createCheckout({
        id: "o",
        amountArs: 1,
        title: "t",
      });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(JSON.parse(String(fetchFn.mock.calls[0][1]!.body)).payer).toEqual({
      email: "buyer@testuser.com",
    });
  });

  it("allows no simulated reply next to a real WhatsApp", () => {
    const container = createContainer(
      readEnv({
        NODE_ENV: "development",
        GOOGLE_PLACES_API_KEY: "key",
        WHATSAPP_TOKEN: "token",
        WHATSAPP_PHONE_NUMBER_ID: "123",
      }),
    );
    expect(container.canSimulateReply).toBe(false);
  });
});

describe("the demo agent", () => {
  async function nameSaved(source: Record<string, string>) {
    const container = createContainer(readEnv(source));
    const place = (await container.places.search("bakery", "Palermo"))[0];
    const business = await container.store.insertBusiness({
      placeId: place.placeId,
      state: "REPLIED",
      offer: "LANDING",
      category: "bakery",
      zone: "Palermo",
      phone: "+5491100000999",
      siteData: null,
      handoff: false,
      contactedAt: null,
      createdAt: new Date(),
    });
    const saveBusinessData = vi.fn(async () => "");
    const nothing = async () => "";
    await container.ai.reply({
      business: business!,
      history: [],
      priceArs: null,
      findings: [],
      clientWroteFirst: false,
      style: "balanced" as const,
      tools: {
        saveBusinessData,
        renderPreview: nothing,
        createPaymentLink: nothing,
        markOptOut: nothing,
        handoff: nothing,
        quoteService: nothing,
      },
    });
    const [[patch]] = saveBusinessData.mock.calls as unknown as [[object]];
    return { patch, listing: place.name };
  }

  it("names the sample after the invented listing", async () => {
    const { patch, listing } = await nameSaved({ NODE_ENV: "development" });
    expect(patch).toMatchObject({ name: listing });
  });
});

describe("when messages reach real people", () => {
  // Nothing listens on port 1; no test here queries it or calls a service.
  const live = {
    NODE_ENV: "development",
    DATABASE_URL: "postgresql://user:password@127.0.0.1:1/db",
    GOOGLE_PLACES_API_KEY: "key",
    WHATSAPP_TOKEN: "token",
    WHATSAPP_PHONE_NUMBER_ID: "123",
  };

  it("leaves a client waiting instead of answering from a script", async () => {
    const messenger = createFakeMessenger();
    const container = createContainer(readEnv(live), {
      clock: fixedClock(NOW),
      store: createMemoryStore({
        businesses: [business("b1", { state: "REPLIED" })],
        messages: [{ ...inbound("b1", hoursAgo(1)), id: "in1" }],
        settings: { paused: false },
      }),
      messenger,
    });
    await expect(container.ai.classify("hola")).rejects.toThrow(
      NotConfiguredError,
    );

    await handleReply(container, "b1", "in1");

    expect(messenger.sent).toEqual([]);
    expect((await container.store.getMessage("in1"))?.status).toBe("RECEIVED");
  });

  it("sends no invented payment link and accepts no simulated payment", async () => {
    const container = createContainer(readEnv(live));
    await expect(
      container.payments.createCheckout({ id: "o", amountArs: 1, title: "t" }),
    ).rejects.toThrow(NotConfiguredError);
    expect(container.simulatedPayments).toBeNull();
    expect(container.canSimulateReply).toBe(false);
  });

  it("does not keep a client's files in memory", async () => {
    const { files } = createContainer(readEnv(live));
    await expect(
      files.put("clients/b1/a.png", new Uint8Array([1]), "image/png"),
    ).rejects.toThrow(NotConfiguredError);
  });

  it("sends nothing without a database to remember opt-outs and sends", async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({ messages: [{ id: "wamid.real" }] }),
    );
    vi.stubGlobal("fetch", fetchFn);
    const { messenger, canSimulateReply } = createContainer(
      readEnv({ ...live, DATABASE_URL: "" }),
    );
    await expect(
      messenger.sendTemplate("+5491123456789", TEMPLATE, ["a"]),
    ).rejects.toThrow(NotConfiguredError);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(canSimulateReply).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe("email alerts to the owner", () => {
  const RESEND = {
    RESEND_API_KEY: "key",
    OWNER_NOTIFICATION_EMAIL: "owner@example.com",
  };

  afterEach(() => vi.unstubAllGlobals());

  async function sentWith(variables: Record<string, string>) {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response('{"id":"1"}'));
    vi.stubGlobal("fetch", fetchFn);
    const { alerts } = createContainer(
      readEnv({ NODE_ENV: "production", ...variables }),
    );
    await alerts?.send({ kind: "HANDOFF", businessId: "b1" });
    return fetchFn.mock.calls.map(([url, init]) => ({
      url,
      ...JSON.parse(String(init?.body)),
    }));
  }

  it.each([
    ["nothing", {}],
    ["no address", { RESEND_API_KEY: "key" }],
    ["no key", { OWNER_NOTIFICATION_EMAIL: "owner@example.com" }],
  ])("sends none with %s set up", async (_, variables) => {
    expect(await sentWith(variables)).toEqual([]);
  });

  it("sends from Resend's test address until there is a domain", async () => {
    expect(await sentWith(RESEND)).toEqual([
      expect.objectContaining({
        url: "https://api.resend.com/emails",
        from: "onboarding@resend.dev",
        to: ["owner@example.com"],
      }),
    ]);
  });

  it("sends from the address given", async () => {
    const [mail] = await sentWith({
      ...RESEND,
      NOTIFICATION_FROM_EMAIL: "alerts@example.com",
    });
    expect(mail.from).toBe("alerts@example.com");
  });

  it("lists the service as configured only with both", () => {
    const state = (variables: Record<string, string>) =>
      configuredServices(readEnv(variables)).find(
        (service) => service.name === "Email alerts (Resend)",
      )?.configured;
    expect(state(RESEND)).toBe(true);
    expect(state({ RESEND_API_KEY: "key" })).toBe(false);
  });
});

describe("the template list", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is read from the account with the token and its id", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () =>
      Response.json({ data: [] }),
    );
    vi.stubGlobal("fetch", fetchFn);
    const { templates } = createContainer(
      readEnv({
        NODE_ENV: "production",
        WHATSAPP_TOKEN: "token",
        WHATSAPP_BUSINESS_ACCOUNT_ID: "555",
      }),
    );
    expect(await templates.list()).toEqual([]);
    expect(String(fetchFn.mock.calls[0][0])).toContain(
      "/555/message_templates",
    );
  });

  // Sending keeps working: only the list is missing.
  it("says the deployment lacks WhatsApp without the account id", async () => {
    const { templates } = createContainer(
      readEnv({ NODE_ENV: "production", WHATSAPP_TOKEN: "token" }),
    );
    const overview = await templates.overview(DEFAULT_SETTINGS);
    expect(overview.error).toContain("not set up in this deployment");
    expect(
      await templates.forSending(DEFAULT_SETTINGS, "FOLLOW_UP"),
    ).toMatchObject({ name: "impulza_seguimiento" });
  });

  it("is invented in demo mode", async () => {
    const { templates } = createContainer(development);
    expect((await templates.list()).length).toBeGreaterThan(3);
  });
});

describe("templates in demo mode", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("never reaches the WhatsApp account, even with its token", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchFn);
    const { templates, demo } = createContainer(
      readEnv({
        NODE_ENV: "development",
        WHATSAPP_TOKEN: "token",
        WHATSAPP_BUSINESS_ACCOUNT_ID: "555",
      }),
    );
    expect(demo).toBe(true);
    await templates.list();
    await templates.create({
      name: "nueva",
      language: "es_AR",
      category: "MARKETING",
      header: "",
      body: "Hola {{1}}, soy Zoe.",
      footer: "",
      example: "La Espiga",
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("data by user", () => {
  // Nothing listens on port 1, and linking is replaced: nothing connects.
  const DATABASE_URL = "postgresql://user:password@127.0.0.1:1/db";
  const deployed = {
    NODE_ENV: "production",
    DATABASE_URL,
    OWNER_CLERK_USER_ID: "user_owner",
  };
  const link = vi.mocked(linkOwner);

  beforeEach(() => {
    link.mockReset().mockResolvedValue();
    vi.mocked(createPrismaStore).mockClear();
  });

  // Webhooks, jobs and public pages have no signed-in user and use this store.
  it("serves the owner's data", () => {
    createContainer(readEnv(deployed));
    expect(createPrismaStore).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      "owner",
    );
  });

  it.each([{}, { VERCEL_ENV: "production" }])(
    "records the owner's sign-in once in the live app %j",
    async (extra) => {
      const container = createContainer(readEnv({ ...deployed, ...extra }));
      await Promise.all([
        container.recordOwnerSignIn(),
        container.recordOwnerSignIn(),
      ]);
      await container.recordOwnerSignIn();
      expect(link).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        "user_owner",
      );
    },
  );

  // The record says the new code is live: see the second multi-user migration.
  it.each([
    ["in development", { NODE_ENV: "development" }],
    ["in a preview deployment", { VERCEL_ENV: "preview" }],
    ["without a database", { DATABASE_URL: "" }],
    ["without an owner", { OWNER_CLERK_USER_ID: "" }],
  ])("records nothing %s", async (_, extra) => {
    const container = createContainer(readEnv({ ...deployed, ...extra }));
    await container.recordOwnerSignIn();
    expect(link).not.toHaveBeenCalled();
  });

  it("lets the owner in when recording fails, and tries again", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    link.mockRejectedValueOnce(new Error("no User table yet"));
    const container = createContainer(readEnv(deployed));

    await expect(container.recordOwnerSignIn()).resolves.toBeUndefined();
    await container.recordOwnerSignIn();

    expect(link).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe("Zoe's AI provider", () => {
  const fetchFn = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchFn
      .mockReset()
      .mockImplementation(async () => new Response("{}", { status: 400 }));
    vi.stubGlobal("fetch", fetchFn);
  });
  afterEach(() => vi.unstubAllGlobals());

  const KEYS = {
    ANTHROPIC_API_KEY: "sk-anthropic",
    OPENAI_API_KEY: "sk-openai",
    GOOGLE_GENERATIVE_AI_API_KEY: "sk-google",
  };

  /** Every address and header of one classification. */
  async function asked(container: ReturnType<typeof createContainer>) {
    fetchFn.mockClear();
    await container.ai.classify("hola").catch(() => {});
    return fetchFn.mock.calls.map(([url, init]) => ({
      host: new URL(String(url)).host,
      headers: JSON.stringify([...new Headers(init?.headers)]),
    }));
  }

  const withKeys = (keys: Record<string, string> = KEYS) =>
    createContainer(readEnv({ NODE_ENV: "production", ...keys }), {
      store: createMemoryStore(),
    });

  it.each([
    [undefined, "api.anthropic.com", "sk-anthropic"],
    ["openai", "api.openai.com", "sk-openai"],
    ["google", "generativelanguage.googleapis.com", "sk-google"],
  ] as const)("asks %s only, with its key", async (chosen, host, key) => {
    const container = withKeys();
    if (chosen) await container.store.updateSettings({ aiProvider: chosen });

    const calls = await asked(container);

    expect(calls.map((call) => call.host)).toEqual([host]);
    expect(calls[0].headers).toContain(key);
    for (const other of Object.values(KEYS).filter((k) => k !== key)) {
      expect(calls[0].headers).not.toContain(other);
    }
  });

  it("follows a change of provider without being rebuilt", async () => {
    const container = withKeys();
    expect((await asked(container))[0].host).toBe("api.anthropic.com");
    await container.store.updateSettings({ aiProvider: "openai" });
    expect((await asked(container))[0].host).toBe("api.openai.com");
  });

  // Another provider's key is not a stand-in.
  it("fails, naming the missing key, when the chosen one has none", async () => {
    const container = withKeys({ ANTHROPIC_API_KEY: "sk-anthropic" });
    await container.store.updateSettings({ aiProvider: "openai" });

    await expect(container.ai.classify("hola")).rejects.toThrow(
      "OpenAI API key",
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("stays scripted in development without any key", async () => {
    const container = createContainer(development);
    await container.store.updateSettings({ aiProvider: "google" });
    await expect(container.ai.classify("hola")).resolves.toBe("OTHER");
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("what a missing key turns off", () => {
  const nothing = {
    search: [],
    send: [],
    reply: [],
    payments: [],
    templates: [],
    alerts: [],
  };
  const missing = (
    variables: Record<string, string>,
    settings = DEFAULT_SETTINGS,
  ) =>
    createContainer(readEnv(variables), {
      store: createMemoryStore(),
    }).missing(settings);
  const PRODUCTION = {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://db",
  };
  const EVERY_KEY = {
    GOOGLE_PLACES_API_KEY: "key",
    WHATSAPP_TOKEN: "token",
    WHATSAPP_PHONE_NUMBER_ID: "1",
    WHATSAPP_BUSINESS_ACCOUNT_ID: "2",
    ANTHROPIC_API_KEY: "key",
    MERCADOPAGO_ACCESS_TOKEN: "token",
    RESEND_API_KEY: "key",
    OWNER_NOTIFICATION_EMAIL: "owner@example.com",
  };

  it("is nothing in demo mode", () => {
    expect(createContainer(readEnv({})).missing(DEFAULT_SETTINGS)).toEqual(
      nothing,
    );
  });

  it("is named for every part without any key", () => {
    expect(missing(PRODUCTION)).toEqual({
      search: ["GOOGLE_PLACES_API_KEY"],
      send: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
      reply: ["ANTHROPIC_API_KEY"],
      payments: ["MERCADOPAGO_ACCESS_TOKEN"],
      templates: ["WHATSAPP_TOKEN", "WHATSAPP_BUSINESS_ACCOUNT_ID"],
      alerts: ["RESEND_API_KEY", "OWNER_NOTIFICATION_EMAIL"],
    });
  });

  it("is nothing with every key", () => {
    expect(missing({ ...PRODUCTION, ...EVERY_KEY })).toEqual(nothing);
  });

  it("names only the keys that are not there", () => {
    const some = missing({
      ...PRODUCTION,
      WHATSAPP_TOKEN: "token",
      RESEND_API_KEY: "key",
    });
    expect(some.send).toEqual(["WHATSAPP_PHONE_NUMBER_ID"]);
    expect(some.alerts).toEqual(["OWNER_NOTIFICATION_EMAIL"]);
  });

  it("asks Zoe for the key of the chosen provider", () => {
    const openai = { ...DEFAULT_SETTINGS, aiProvider: "openai" as const };
    const anthropicOnly = { ...PRODUCTION, ANTHROPIC_API_KEY: "key" };
    const openaiOnly = { ...PRODUCTION, OPENAI_API_KEY: "key" };
    expect(missing(anthropicOnly, openai).reply).toEqual(["OPENAI_API_KEY"]);
    expect(missing(openaiOnly, openai).reply).toEqual([]);
    expect(missing(openaiOnly).reply).toEqual(["ANTHROPIC_API_KEY"]);
  });

  // A developer's fakes stand in, so nothing is off.
  it("is nothing where fakes stand in", () => {
    expect(
      missing({ NODE_ENV: "development", DATABASE_URL: "postgresql://db" }),
    ).toEqual({ ...nothing, search: ["GOOGLE_PLACES_API_KEY"] });
  });

  it("turns sending off where a fake must not stand in", () => {
    const real = missing({
      NODE_ENV: "development",
      DATABASE_URL: "postgresql://db",
      GOOGLE_PLACES_API_KEY: "key",
    });
    expect(real.send).toEqual(["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]);
    expect(real.templates).toEqual([
      "WHATSAPP_TOKEN",
      "WHATSAPP_BUSINESS_ACCOUNT_ID",
    ]);
    expect(missing({ NODE_ENV: "development", ...EVERY_KEY }).send).toEqual([
      "DATABASE_URL",
    ]);
  });

  it("is nothing for what was put in its place", () => {
    const container = createContainer(production, {
      store: createMemoryStore(),
      places: createFakePlaces(() => []),
      messenger: createFakeMessenger(),
      ai: createFakeSalesAi(),
      payments: createFakePayments(),
    });
    expect(container.missing(DEFAULT_SETTINGS)).toMatchObject({
      search: [],
      send: [],
      reply: [],
      payments: [],
    });
  });
});

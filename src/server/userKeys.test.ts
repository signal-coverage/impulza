import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemorySecrets } from "@/src/adapters/memory/secrets";
import { linkOwner } from "@/src/adapters/prisma/owner";
import { SERVICE_KEYS, type ServiceKey } from "@/src/domain/serviceKey";
import { NotConfiguredError } from "@/src/ports/errors";
import { createContainers, type Container } from "@/src/server/container";
import { readEnv } from "@/src/server/env";

vi.mock("@/src/adapters/prisma/owner", () => ({ linkOwner: vi.fn() }));

const OWNER = "owner";
const GUEST = "guest";

// Made for this run, never written down.
const newMasterKey = () => randomBytes(32).toString("base64");
const MASTER_KEY = newMasterKey();

/** One value per key, as the deployment has them today. */
const DEPLOYMENT: Record<ServiceKey, string> = {
  GOOGLE_PLACES_API_KEY: "env-places",
  GOOGLE_PAGESPEED_API_KEY: "env-pagespeed",
  ANTHROPIC_API_KEY: "env-anthropic",
  OPENAI_API_KEY: "env-openai",
  GOOGLE_GENERATIVE_AI_API_KEY: "env-google",
  MERCADOPAGO_ACCESS_TOKEN: "env-mp",
  MERCADOPAGO_WEBHOOK_SECRET: "env-mp-secret",
  MERCADOPAGO_PAYER_EMAIL: "env@testuser.com",
  RESEND_API_KEY: "env-resend",
  OWNER_NOTIFICATION_EMAIL: "env@example.com",
  NOTIFICATION_FROM_EMAIL: "env-from@example.com",
};

/** One number for everyone: WhatsApp is set in the deployment only. */
const WHATSAPP = {
  WHATSAPP_TOKEN: "env-whatsapp",
  WHATSAPP_PHONE_NUMBER_ID: "111",
  WHATSAPP_BUSINESS_ACCOUNT_ID: "222",
  WHATSAPP_VERIFY_TOKEN: "env-verify",
  WHATSAPP_APP_SECRET: "env-app-secret",
  WHATSAPP_TEMPLATE_NAME: "shared_template",
  WHATSAPP_TEMPLATE_LANGUAGE: "es",
};

const SHARED = {
  whatsappToken: "env-whatsapp",
  whatsappPhoneNumberId: "111",
  whatsappBusinessAccountId: "222",
  whatsappVerifyToken: "env-verify",
  whatsappAppSecret: "env-app-secret",
  whatsappTemplateName: "shared_template",
  whatsappTemplateLanguage: "es",
};

const PLATFORM = {
  NODE_ENV: "production",
  APP_URL: "https://impulza.example",
  ...WHATSAPP,
};

const envOf = (variables: Record<string, string>) =>
  readEnv({ ...PLATFORM, ...variables });

const FULL = { ...DEPLOYMENT, SECRETS_MASTER_KEY: MASTER_KEY };

const fetchFn = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchFn
    .mockReset()
    .mockImplementation(async () =>
      Response.json({ messages: [{ id: "wamid.1" }] }),
    );
  vi.stubGlobal("fetch", fetchFn);
});
afterEach(() => vi.unstubAllGlobals());

/** What a send carries: which token and which number. */
async function sendsWith(container: Container) {
  fetchFn.mockClear();
  await container.messenger.sendText("+5491123456789", "hola");
  const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
  return {
    token: (init.headers as Record<string, string>).Authorization,
    url,
  };
}

/** A database, which real WhatsApp sends need. Nothing listens on port 1. */
const DATABASE = {
  DATABASE_URL: "postgresql://user:password@127.0.0.1:1/db",
};

describe("before the owner does anything", () => {
  it.each([
    ["without a master key", {}],
    ["with a master key and nothing saved", { SECRETS_MASTER_KEY: MASTER_KEY }],
  ])("uses the deployment's variables %s", async (_, extra) => {
    const containers = createContainers(
      envOf({ ...DEPLOYMENT, ...DATABASE, ...extra }),
      { secrets: createMemorySecrets() },
    );
    const container = await containers.get();

    expect(container.env).toMatchObject({
      anthropicApiKey: "env-anthropic",
      mercadoPagoWebhookSecret: "env-mp-secret",
      ...SHARED,
    });
    expect(await sendsWith(container)).toEqual({
      token: "Bearer env-whatsapp",
      url: expect.stringContaining("/111/messages"),
    });
  });

  it("says why nothing can be saved without a master key", async () => {
    const containers = createContainers(envOf(DEPLOYMENT), {
      secrets: createMemorySecrets(),
    });
    const { keys } = await containers.get();

    expect(keys.blocked).toContain("SECRETS_MASTER_KEY is not set");
    await expect(keys.save("ANTHROPIC_API_KEY", "sk-value")).rejects.toThrow(
      "SECRETS_MASTER_KEY is not set",
    );
  });

  it("says why with a master key that is not one, and keeps going", async () => {
    const containers = createContainers(
      envOf({ ...DEPLOYMENT, SECRETS_MASTER_KEY: "too-short" }),
      { secrets: createMemorySecrets() },
    );
    const { keys, env } = await containers.get();

    expect(keys.blocked).toContain("32 random bytes");
    expect(keys.blocked).not.toContain("too-short");
    expect(env.anthropicApiKey).toBe("env-anthropic");
  });

  it("says why before the migration has run", async () => {
    const containers = createContainers(envOf(FULL), {
      secrets: () => ({
        list: async () => null,
        put: async () => {},
        remove: async () => {},
      }),
    });
    const { keys, env } = await containers.get();

    expect(keys.blocked).toContain("migration");
    expect(env.anthropicApiKey).toBe("env-anthropic");
    await expect(keys.save("ANTHROPIC_API_KEY", "sk")).rejects.toThrow();
  });

  it("says why without a database", async () => {
    const containers = createContainers(envOf(FULL));
    const { keys } = await containers.get();
    expect(keys.blocked).toContain("DATABASE_URL");
    await expect(keys.remove("ANTHROPIC_API_KEY")).rejects.toThrow(
      "DATABASE_URL",
    );
  });

  it("keeps demo mode, which saves no keys", async () => {
    const containers = createContainers(readEnv({ NODE_ENV: "development" }));
    const container = await containers.get();

    expect(container.demo).toBe(true);
    expect(container.keys.blocked).toContain("Demo mode");
    expect((await container.store.listBusinesses()).length).toBeGreaterThan(0);
    // The same data on the next request.
    expect((await containers.get()).store).toBe(container.store);
  });
});

describe("keys typed in the app", () => {
  const save = async (
    containers: ReturnType<typeof createContainers>,
    name: ServiceKey,
    value: string,
    userId = OWNER,
  ) => (await containers.get(userId)).keys.save(name, value);

  it("win over the deployment's variables", async () => {
    const secrets = createMemorySecrets();
    const containers = createContainers(envOf({ ...FULL, ...DATABASE }), {
      secrets,
    });
    await save(containers, "MERCADOPAGO_ACCESS_TOKEN", "saved-token");

    const container = await containers.get();

    expect(container.env.mercadoPagoAccessToken).toBe("saved-token");
    expect([...container.keys.saved]).toEqual([
      ["MERCADOPAGO_ACCESS_TOKEN", null],
    ]);
    // Only ciphertext reaches the database.
    expect(JSON.stringify(await secrets(OWNER).list())).not.toContain(
      "saved-token",
    );
  });

  it("are all there is once the variables are removed", async () => {
    const containers = createContainers(
      envOf({ ...DATABASE, SECRETS_MASTER_KEY: MASTER_KEY }),
      { secrets: createMemorySecrets() },
    );
    for (const name of SERVICE_KEYS) {
      await save(containers, name, `saved-${DEPLOYMENT[name]}`);
    }

    const container = await containers.get();

    expect(container.env).toMatchObject({
      googlePlacesApiKey: "saved-env-places",
      anthropicApiKey: "saved-env-anthropic",
      mercadoPagoWebhookSecret: "saved-env-mp-secret",
      resendApiKey: "saved-env-resend",
      notificationFromEmail: "saved-env-from@example.com",
    });
    expect(container.alerts).toBeDefined();
    expect((await sendsWith(container)).token).toBe("Bearer env-whatsapp");
  });

  // Another instance of the app, which never handled the save.
  it("change everywhere when replaced or removed, without a redeploy", async () => {
    const secrets = createMemorySecrets();
    const env = envOf({ ...FULL, ...DATABASE });
    const one = createContainers(env, { secrets });
    const other = createContainers(env, { secrets });
    const places = async () => (await other.get()).env.googlePlacesApiKey;
    expect(await places()).toBe("env-places");

    await save(one, "GOOGLE_PLACES_API_KEY", "first");
    expect(await places()).toBe("first");

    await save(one, "GOOGLE_PLACES_API_KEY", "second");
    expect(await places()).toBe("second");

    await (await one.get()).keys.remove("GOOGLE_PLACES_API_KEY");
    expect(await places()).toBe("env-places");
  });

  it("do not rebuild anything until something changes", async () => {
    const containers = createContainers(envOf(FULL), {
      secrets: createMemorySecrets(),
    });
    const first = await containers.get();
    expect(await containers.get()).toBe(first);

    await save(containers, "ANTHROPIC_API_KEY", "sk-new");
    const second = await containers.get();

    expect(second).not.toBe(first);
    // The guard against two daily runs at once is kept by the store.
    expect(second.store).toBe(first.store);
    expect(await containers.get()).toBe(second);
  });

  it("ignores a saved row that is not a service key", async () => {
    const secrets = createMemorySecrets();
    const containers = createContainers(envOf(FULL), { secrets });
    await save(containers, "ANTHROPIC_API_KEY", "sk-new");
    const [row] = (await secrets(OWNER).list())!;
    await secrets(OWNER).put({ ...row, name: "DATABASE_URL" });

    const { env, keys } = await containers.get();

    expect(env.databaseUrl).toBeUndefined();
    expect([...keys.saved.keys()]).toEqual(["ANTHROPIC_API_KEY"]);
  });
});

describe("a user who is not the owner", () => {
  const PLATFORM_ONLY = { ...FULL, ...DATABASE };

  it("gets none of the deployment's keys", async () => {
    const containers = createContainers(envOf(PLATFORM_ONLY), {
      secrets: createMemorySecrets(),
    });
    const guest = await containers.get(GUEST);

    for (const value of Object.values(DEPLOYMENT)) {
      expect(Object.values(guest.env)).not.toContain(value);
    }
    // What the deployment is for still reaches them.
    expect(guest.env.appUrl).toBe("https://impulza.example");
    await expect(guest.places.search("a", "b")).rejects.toThrow(
      NotConfiguredError,
    );
    await expect(guest.auditor.audit("https://x.com")).rejects.toThrow(
      NotConfiguredError,
    );
    await expect(guest.ai.classify("hola")).rejects.toThrow(NotConfiguredError);
    await expect(
      guest.payments.createCheckout({ id: "o", amountArs: 1, title: "t" }),
    ).rejects.toThrow(NotConfiguredError);
    expect(guest.alerts).toBeUndefined();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("shares the deployment's WhatsApp number and templates", async () => {
    const containers = createContainers(envOf(PLATFORM_ONLY), {
      secrets: createMemorySecrets(),
    });
    const guest = await containers.get(GUEST);

    expect(guest.env).toMatchObject(SHARED);
    expect(await sendsWith(guest)).toEqual({
      token: "Bearer env-whatsapp",
      url: expect.stringContaining("/111/messages"),
    });
  });

  // Saved while each user typed their own.
  it.each([
    ["the master key", {}],
    ["another master key", { SECRETS_MASTER_KEY: newMasterKey() }],
    ["no master key", { SECRETS_MASTER_KEY: "" }],
  ])("ignores WhatsApp rows saved before, with %s", async (_, master) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    warn.mockClear();
    const secrets = createMemorySecrets();
    for (const userId of [OWNER, GUEST]) {
      for (const name of Object.keys(WHATSAPP)) {
        await secrets(userId).put({ name, value: "v1.old", keyVersion: 1 });
      }
    }
    const containers = createContainers(
      envOf({ ...PLATFORM_ONLY, ...master }),
      { secrets },
    );

    for (const userId of [OWNER, GUEST]) {
      const { env, keys } = await containers.get(userId);
      expect(env).toMatchObject(SHARED);
      expect([...keys.saved]).toEqual([]);
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it("uses their own keys and never the owner's", async () => {
    const containers = createContainers(envOf(PLATFORM_ONLY), {
      secrets: createMemorySecrets(),
    });
    await (await containers.get(OWNER)).keys.save("ANTHROPIC_API_KEY", "own");
    await (
      await containers.get(GUEST)
    ).keys.save("MERCADOPAGO_ACCESS_TOKEN", "guests");

    const guest = await containers.get(GUEST);

    expect(guest.env.anthropicApiKey).toBeUndefined();
    expect(guest.env.mercadoPagoAccessToken).toBe("guests");
    expect((await containers.get(OWNER)).env.mercadoPagoAccessToken).toBe(
      "env-mp",
    );
  });

  it("does not record their sign-in as the owner's", async () => {
    vi.mocked(linkOwner).mockClear();
    const containers = createContainers(
      envOf({ ...PLATFORM_ONLY, OWNER_CLERK_USER_ID: "user_owner" }),
      { secrets: createMemorySecrets() },
    );
    await (await containers.get(GUEST)).recordOwnerSignIn();
    expect(linkOwner).not.toHaveBeenCalled();
  });
});

describe("a master key that is not the one that saved", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  async function rotated(extra: Record<string, string>) {
    const secrets = createMemorySecrets();
    const before = createContainers(envOf(FULL), { secrets });
    await (
      await before.get()
    ).keys.save("GOOGLE_PLACES_API_KEY", "saved-token");
    warn.mockClear();
    return createContainers(envOf({ ...DEPLOYMENT, ...DATABASE, ...extra }), {
      secrets,
    });
  }

  it.each([
    ["another one", newMasterKey()],
    ["a broken one", "not-a-key"],
  ])("leaves the key unset with %s, without failing", async (_, master) => {
    const containers = await rotated({ SECRETS_MASTER_KEY: master });
    const container = await containers.get();

    expect([...container.keys.saved]).toEqual([
      ["GOOGLE_PLACES_API_KEY", "UNREADABLE"],
    ]);
    // The variable may be the key the saved one replaced.
    expect(container.env.googlePlacesApiKey).toBeUndefined();
    await expect(container.places.search("a", "b")).rejects.toThrow(
      NotConfiguredError,
    );
    expect(fetchFn).not.toHaveBeenCalled();
    // The rest works.
    expect(container.env.anthropicApiKey).toBe("env-anthropic");
    expect(warn).toHaveBeenCalledOnce();
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).toContain("GOOGLE_PLACES_API_KEY");
    expect(logged).not.toContain("saved-token");
    expect(logged).not.toContain(master);
  });

  it("lets the key be typed again, or removed", async () => {
    const containers = await rotated({ SECRETS_MASTER_KEY: newMasterKey() });
    await (
      await containers.get()
    ).keys.save("GOOGLE_PLACES_API_KEY", "typed-again");
    expect((await containers.get()).env.googlePlacesApiKey).toBe("typed-again");

    const again = await rotated({ SECRETS_MASTER_KEY: newMasterKey() });
    await (await again.get()).keys.remove("GOOGLE_PLACES_API_KEY");
    expect((await again.get()).env.googlePlacesApiKey).toBe("env-places");
  });

  // Without a master key nothing changes from how it was before this.
  it("uses the variables when there is no master key at all", async () => {
    const containers = await rotated({});
    const container = await containers.get();

    expect([...container.keys.saved]).toEqual([
      ["GOOGLE_PLACES_API_KEY", "NO_MASTER_KEY"],
    ]);
    expect(container.env.googlePlacesApiKey).toBe("env-places");
    await container.keys.remove("GOOGLE_PLACES_API_KEY");
    expect([...(await containers.get()).keys.saved]).toEqual([]);
  });
});

describe("saving a key", () => {
  it("validates it here too, without repeating it", async () => {
    const containers = createContainers(envOf(FULL), {
      secrets: createMemorySecrets(),
    });
    const { keys } = await containers.get();

    const failure = await keys
      .save("MERCADOPAGO_ACCESS_TOKEN", "bad\nvalue")
      .catch((error: Error) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(String(failure)).not.toContain("bad");
    expect([...(await containers.get()).keys.saved]).toEqual([]);
  });
});

// A developer's server on the database of the live app, which holds the keys.
describe("a database with saved keys that are not in use", () => {
  it.each([
    ["no master key", {}],
    ["another master key", { SECRETS_MASTER_KEY: newMasterKey() }],
  ])("gets no fake that marks work as done, with %s", async (_, master) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const secrets = createMemorySecrets();
    const live = createContainers(envOf(FULL), { secrets });
    await (await live.get()).keys.save("GOOGLE_PLACES_API_KEY", "saved-token");

    const local = await createContainers(
      readEnv({ NODE_ENV: "development", ...DATABASE, ...master }),
      { secrets },
    ).get();

    await expect(local.messenger.sendText("+549", "x")).rejects.toThrow(
      NotConfiguredError,
    );
    await expect(local.ai.classify("hola")).rejects.toThrow(NotConfiguredError);
    await expect(local.files.get("x")).rejects.toThrow(NotConfiguredError);
    expect(local.simulatedPayments).toBeNull();
    expect(local.canSimulateReply).toBe(false);
  });
});

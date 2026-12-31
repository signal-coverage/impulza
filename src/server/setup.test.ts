import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemorySecrets } from "@/src/adapters/memory/secrets";
import { createMemoryStore } from "@/src/adapters/memory/store";
import type { AiProvider } from "@/src/domain/aiProvider";
import type { ServiceKey } from "@/src/domain/serviceKey";
import { createContainer } from "@/src/server/container";
import { readEnv } from "@/src/server/env";
import { keysToSetUp, setupDue } from "@/src/server/setup";
import { openUserKeys } from "@/src/server/userKeys";

// Made for this run, never written down.
const newMasterKey = () => randomBytes(32).toString("base64");
const MASTER_KEY = newMasterKey();

/** What the panel cannot work without, with Anthropic writing the replies. */
const REQUIRED: Partial<Record<ServiceKey, string>> = {
  GOOGLE_PLACES_API_KEY: "places",
  ANTHROPIC_API_KEY: "anthropic",
  MERCADOPAGO_ACCESS_TOKEN: "mp",
  MERCADOPAGO_WEBHOOK_SECRET: "mp-secret",
};
const NAMES = Object.keys(REQUIRED) as ServiceKey[];

interface Setup {
  saved?: Partial<Record<ServiceKey, string>>;
  provider?: AiProvider;
  /** The deployment's variables. */
  variables?: Record<string, string | undefined>;
  /** The one the app runs with, when it is not the one that saved the keys. */
  masterKey?: string;
  /** The database has no table for keys yet. */
  unmigrated?: boolean;
}

/** The owner of a deployment that can save keys, with these saved. */
async function user({
  saved = REQUIRED,
  provider = "anthropic",
  variables = {},
  masterKey = MASTER_KEY,
  unmigrated = false,
}: Setup = {}) {
  const secrets = createMemorySecrets()("owner");
  const platform = (secretsMasterKey: string) =>
    readEnv({
      NODE_ENV: "production",
      SECRETS_MASTER_KEY: secretsMasterKey,
      ...variables,
    });
  const open = async (secretsMasterKey: string) =>
    openUserKeys({
      platform: platform(secretsMasterKey),
      userId: "owner",
      secrets,
      sealed: unmigrated ? null : await secrets.list(),
    });
  if (!unmigrated) {
    const { keys } = await openUserKeys({
      platform: platform(MASTER_KEY),
      userId: "owner",
      secrets,
      sealed: [],
    });
    for (const [name, value] of Object.entries(saved)) {
      await keys.save(name as ServiceKey, value);
    }
  }
  const { env, keys } = await open(masterKey);
  return createContainer(
    env,
    { keys, store: createMemoryStore({ settings: { aiProvider: provider } }) },
    { db: null },
  );
}

const due = async (setup?: Setup) => {
  const container = await user(setup);
  return setupDue(async () => container);
};

const without = (name: ServiceKey) => {
  const saved = { ...REQUIRED };
  delete saved[name];
  return saved;
};

describe("whether the panel still leads to the setup", () => {
  afterEach(() => vi.restoreAllMocks());

  // Nobody may be sent to a setup they cannot complete.
  describe("where keys cannot be saved", () => {
    it("never does in demo mode", async () => {
      const demo = createContainer(readEnv({}));
      await expect(setupDue(async () => demo)).resolves.toBe(false);
    });

    it("never does without a master key, or with a bad one", async () => {
      await expect(due({ saved: {}, masterKey: "" })).resolves.toBe(false);
      await expect(due({ saved: {}, masterKey: "short" })).resolves.toBe(false);
    });

    it("never does before the table for keys exists", async () => {
      await expect(due({ unmigrated: true })).resolves.toBe(false);
    });

    // Nobody is kept from the panel, which says itself what fails.
    it("does not when the services cannot be read", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      await expect(
        setupDue(async () => {
          throw new Error("database down");
        }),
      ).resolves.toBe(false);
      expect(warn).toHaveBeenCalledOnce();
    });
  });

  it("does not once every required key is saved", async () => {
    await expect(due()).resolves.toBe(false);
  });

  it.each(NAMES)("does while %s is not saved", async (name) => {
    await expect(due({ saved: without(name) })).resolves.toBe(true);
  });

  it("asks for no WhatsApp key: the number is the deployment's", async () => {
    const container = await user({ saved: {} });
    expect(keysToSetUp(container, { aiProvider: "anthropic" })).toEqual(NAMES);
  });

  it("does not count the deployment's variables, though they work", async () => {
    const variables = { ...REQUIRED, DATABASE_URL: undefined };
    const container = await user({ saved: {}, variables });
    expect(container.env.googlePlacesApiKey).toBe("places");
    await expect(setupDue(async () => container)).resolves.toBe(true);
  });

  it("asks for the key of the chosen AI provider only", async () => {
    await expect(due({ provider: "openai" })).resolves.toBe(true);
    await expect(
      due({
        provider: "openai",
        saved: { ...without("ANTHROPIC_API_KEY"), OPENAI_API_KEY: "openai" },
      }),
    ).resolves.toBe(false);
  });

  it("counts a key that can no longer be read as missing", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(due({ masterKey: newMasterKey() })).resolves.toBe(true);
  });
});

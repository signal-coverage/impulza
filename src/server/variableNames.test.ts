/** No message the server sends to the browser names an environment variable. */
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createMemorySecrets } from "@/src/adapters/memory/secrets";
import { appBaseUrl } from "@/src/application/appUrl";
import { createContainer, createContainers } from "@/src/server/container";
import { readEnv } from "@/src/server/env";
import { appRouter } from "@/src/server/trpc/router";

const VARIABLE_ID = /\b[A-Z0-9]+(_[A-Z0-9]+)+\b/;

const failure = async (action: () => unknown): Promise<string> => {
  try {
    await action();
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("Nothing failed");
};

describe("a service that is not set up", () => {
  // Production with nothing set: every port that can be missing is.
  const { store, places, messenger, templates, ai, files, payments, jobs } =
    createContainer(readEnv({ NODE_ENV: "production" }));

  it.each([
    ["the database", () => store.listBusinesses()],
    ["places", () => places.details("id")],
    ["WhatsApp", () => messenger.sendText("54911", "hi")],
    ["the template list", () => templates.list()],
    ["Zoe", () => ai.classify("hi")],
    ["file storage", () => files.get("a")],
    ["payments", () => payments.getCheckout("1")],
    ["jobs", () => jobs.deliverOrder("1")],
    ["the app's address", () => appBaseUrl({ production: true })],
  ])("says so for %s without naming a variable", async (_, action) => {
    const message = await failure(action);
    expect(message).toContain("is not configured");
    expect(message).not.toMatch(VARIABLE_ID);
  });

  it("says so for a database needed before real sends", async () => {
    const { messenger } = createContainer(
      readEnv({
        NODE_ENV: "production",
        WHATSAPP_TOKEN: "token",
        WHATSAPP_PHONE_NUMBER_ID: "1",
      }),
    );
    expect(await failure(() => messenger.sendText("54911", "hi"))).not.toMatch(
      VARIABLE_ID,
    );
  });
});

describe("saving a key", () => {
  const VARIABLES = {
    NODE_ENV: "development",
    GOOGLE_PLACES_API_KEY: "env-places",
    SECRETS_MASTER_KEY: randomBytes(32).toString("base64"),
  };

  const open = async (variables: Record<string, string>, database = true) =>
    createContainers(
      readEnv(variables),
      database ? { secrets: createMemorySecrets() } : {},
    ).get();

  it.each([
    ["without a master key", { ...VARIABLES, SECRETS_MASTER_KEY: "" }, true],
    [
      "with a master key that is not one",
      { ...VARIABLES, SECRETS_MASTER_KEY: "too-short" },
      true,
    ],
    ["without a database", VARIABLES, false],
  ])("says why not %s", async (_, variables, database) => {
    const { keys } = await open(variables, database);
    expect(keys.blocked).toBeTruthy();
    expect(keys.blocked).not.toMatch(VARIABLE_ID);
    expect(
      await failure(() => keys.save("ANTHROPIC_API_KEY", "sk")),
    ).not.toMatch(VARIABLE_ID);
  });

  it("does not list the keys when asked for an unknown one", async () => {
    const container = await open(VARIABLES);
    const api = appRouter.createCaller({ container, isOwner: true });
    // Over HTTP the panel gets the issues' messages: see the error formatter.
    await expect(
      api.keys.remove({ name: "nothing" as "ANTHROPIC_API_KEY" }),
    ).rejects.toMatchObject({
      cause: { issues: [{ message: "Unknown key" }] },
    });
  });
});

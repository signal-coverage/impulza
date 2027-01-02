import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSalesAi } from "@/src/adapters/ai/salesAi";
import { business, inbound, NOW } from "@/src/application/testFixtures";
import type { AiProvider } from "@/src/domain/aiProvider";
import { TransientAiError } from "@/src/ports/errors";

const fetchFn = vi.fn<typeof fetch>();

// Refused at once, so only what was asked for matters.
beforeEach(() => {
  fetchFn
    .mockReset()
    .mockImplementation(async () => new Response("{}", { status: 400 }));
  vi.stubGlobal("fetch", fetchFn);
  // None of these may stand in for the key that is passed.
  vi.stubEnv("ANTHROPIC_API_KEY", "env-anthropic");
  vi.stubEnv("OPENAI_API_KEY", "env-openai");
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "env-google");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Where the classifier call went, with which key and for which model. */
async function classifying(provider: AiProvider) {
  await expect(
    createSalesAi(provider, "typed-key").classify("hola"),
  ).rejects.toThrow();
  const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
  return {
    url: String(url),
    headers: JSON.stringify([...new Headers(init.headers)]),
    model: (JSON.parse(String(init.body)) as { model?: string }).model,
  };
}

describe("createSalesAi", () => {
  it.each([
    ["anthropic", "api.anthropic.com", "claude-haiku-5-5"],
    ["openai", "api.openai.com", "gpt-6-luna"],
  ] as const)("classifies with %s", async (provider, host, model) => {
    const call = await classifying(provider);
    expect(new URL(call.url).host).toBe(host);
    expect(call.headers).toContain("typed-key");
    expect(call.headers).not.toContain("env-");
    expect(call.model).toBe(model);
  });

  // Gemini names the model in the address.
  it("classifies with google", async () => {
    const call = await classifying("google");
    expect(new URL(call.url).host).toBe("generativelanguage.googleapis.com");
    expect(call.url).toContain("models/gemini-3.5-flash-lite:");
    expect(call.headers).toContain("typed-key");
    expect(call.headers).not.toContain("env-");
  });

  it.each([
    ["anthropic", "claude-sonnet-5-6"],
    ["openai", "gpt-6.2-sol"],
    ["google", "gemini-3.8-flash"],
  ] as const)(
    "replies with the bigger model of %s",
    async (provider, model) => {
      const tools = {
        saveBusinessData: async () => "",
        renderPreview: async () => "",
        createPaymentLink: async () => "",
        quoteService: async () => "",
        markOptOut: async () => "",
        handoff: async () => "",
      };
      await expect(
        createSalesAi(provider, "typed-key").reply({
          business: business("a", { state: "REPLIED" }),
          history: [inbound("a", NOW)],
          priceArs: null,
          findings: [],
          clientWroteFirst: false,
          style: "balanced" as const,
          tools,
        }),
      ).rejects.toThrow();
      const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
      expect(`${String(url)} ${String(init.body)}`).toContain(model);
    },
  );
});

const replying = (provider: AiProvider) =>
  createSalesAi(provider, "typed-key").reply({
    business: business("a", { state: "REPLIED" }),
    history: [inbound("a", NOW)],
    priceArs: null,
    findings: [],
    clientWroteFirst: false,
    style: "balanced" as const,
    tools: {
      saveBusinessData: async () => "",
      renderPreview: async () => "",
      createPaymentLink: async () => "",
      quoteService: async () => "",
      markOptOut: async () => "",
      handoff: async () => "",
    },
  });

/** The provider answering every call like this, with no wait between tries. */
const answering = (status: number, body: object) =>
  fetchFn.mockImplementation(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "retry-after-ms": "0" },
      }),
  );

const googleError = (status: number, message: string) => ({
  error: { code: status, message, status: "UNAVAILABLE" },
});

const failureOf = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: unknown) => error,
  );

describe("a failure that a later try may not have", () => {
  it.each([
    [503, "This model is currently experiencing high demand."],
    [429, "You exceeded your current quota, please check your billing."],
    [500, "Internal error"],
  ])("is told apart: %i", async (status, message) => {
    answering(status, googleError(status, message));
    expect(await failureOf(replying("google"))).toBeInstanceOf(
      TransientAiError,
    );
    expect(
      await failureOf(createSalesAi("google", "k").classify("hola")),
    ).toBeInstanceOf(TransientAiError);
  });

  it("covers a network that does not answer", async () => {
    vi.useFakeTimers();
    try {
      fetchFn.mockImplementation(async () => {
        throw new TypeError("fetch failed", { cause: new Error("ECONNRESET") });
      });
      const failure = failureOf(replying("anthropic"));
      await vi.runAllTimersAsync();
      expect(await failure).toBeInstanceOf(TransientAiError);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["a bad request", "google", 400, googleError(400, "Invalid argument")],
    ["an invalid key", "anthropic", 401, {}],
    [
      "no credit left",
      "openai",
      429,
      { error: { message: "Quota", code: "insufficient_quota" } },
    ],
    [
      "prepaid credit used up",
      "google",
      429,
      googleError(429, "Your prepayment credits are depleted."),
    ],
  ] as const)("does not cover %s", async (_, provider, status, body) => {
    answering(status, body);
    const failure = await failureOf(replying(provider));
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(TransientAiError);
  });
});

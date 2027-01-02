import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSalesAi } from "@/src/adapters/ai/salesAi";
import { business, inbound, NOW } from "@/src/application/testFixtures";
import type { AiProvider } from "@/src/domain/aiProvider";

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

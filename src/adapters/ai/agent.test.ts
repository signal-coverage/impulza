import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { createSalesReply, MAX_STEPS } from "@/src/adapters/ai/agent";
import { business, inbound, NOW } from "@/src/application/testFixtures";
import type { AgentTools } from "@/src/ports/salesAi";

type Result = Awaited<ReturnType<MockLanguageModelV4["doGenerate"]>>;

const usage: Result["usage"] = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};
const says = (
  text: string,
  finish: "stop" | "length" | "content-filter" = "stop",
): Result => ({
  content: [{ type: "text", text }],
  finishReason: { unified: finish, raw: undefined },
  usage,
  warnings: [],
});
const calls = (toolName: string, input: object = {}): Result => ({
  content: [
    {
      type: "tool-call",
      toolCallId: crypto.randomUUID(),
      toolName,
      input: JSON.stringify(input),
    },
  ],
  finishReason: { unified: "tool-calls", raw: undefined },
  usage,
  warnings: [],
});

const tools = () =>
  ({
    saveBusinessData: vi.fn(async () => "Saved."),
    renderPreview: vi.fn(async () => "https://x/p/1"),
    createPaymentLink: vi.fn(async () => "https://x/pay"),
    markOptOut: vi.fn(async () => "Opted out."),
    handoff: vi.fn(async () => "Handed off."),
    quoteService: vi.fn(async () => "Noted."),
  }) satisfies AgentTools;

const input = (agentTools: AgentTools) => ({
  business: business("b1"),
  history: [{ ...inbound("b1", NOW), body: "Soy La Espiga" }],
  priceArs: null,
  findings: ["No usa HTTPS"],
  clientWroteFirst: false,
  style: "balanced" as const,
  tools: agentTools,
});

describe("createSalesReply", () => {
  it("runs the tools the model asks for and returns its text", async () => {
    const results = [
      calls("saveBusinessData", { name: "La Espiga" }),
      calls("handoff", { reason: "price" }),
      says("Listo"),
    ];
    const model = new MockLanguageModelV4({
      doGenerate: async () => results.shift()!,
    });
    const agentTools = tools();
    await expect(createSalesReply(model)(input(agentTools))).resolves.toBe(
      "Listo",
    );
    expect(agentTools.saveBusinessData).toHaveBeenCalledWith({
      name: "La Espiga",
    });
    expect(agentTools.handoff).toHaveBeenCalledWith("price");

    const [first] = model.doGenerateCalls;
    expect(first.prompt[0]).toMatchObject({
      role: "system",
      content: expect.stringContaining("No usa HTTPS"),
    });
    expect(first.prompt[1]).toMatchObject({ role: "user" });
    expect(first.tools?.map((t) => t.name)).toEqual([
      "saveBusinessData",
      "renderPreview",
      "createPaymentLink",
      "markOptOut",
      "handoff",
      "quoteService",
    ]);
  });

  it("lets the model ask for the quote of an additional service", async () => {
    const results = [calls("quoteService"), says("Listo")];
    const model = new MockLanguageModelV4({
      doGenerate: async () => results.shift()!,
    });
    const agentTools = tools();
    await createSalesReply(model)(input(agentTools));
    expect(agentTools.quoteService).toHaveBeenCalledOnce();
  });

  it("caps the output of every step", async () => {
    const results = [calls("renderPreview"), says("Listo")];
    const model = new MockLanguageModelV4({
      doGenerate: async () => results.shift()!,
    });
    await createSalesReply(model)(input(tools()));
    expect(model.doGenerateCalls.map((c) => c.maxOutputTokens)).toEqual([
      8_000, 8_000,
    ]);
  });

  it("gives the saved data to the model outside its instructions", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => says("ok"),
    });
    await createSalesReply(model)({
      ...input(tools()),
      business: business("b1", { siteData: { name: "La Espiga" } }),
    });
    const [system, data] = model.doGenerateCalls[0].prompt;
    expect(system.content).not.toContain("La Espiga");
    expect(data.role).toBe("user");
    expect(JSON.stringify(data.content)).toContain("La Espiga");
  });

  it("offers no way to set a price or an order status", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => says("ok"),
    });
    await createSalesReply(model)(input(tools()));
    const schemas = JSON.stringify(model.doGenerateCalls[0].tools);
    expect(schemas).not.toMatch(/amount|price"|status|photos/i);
  });

  it(`stops after ${MAX_STEPS} tool steps and gives no answer`, async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => calls("renderPreview"),
    });
    await expect(createSalesReply(model)(input(tools()))).rejects.toThrow();
    expect(model.doGenerateCalls).toHaveLength(6);
  });

  it.each(["length", "content-filter"] as const)(
    "gives no answer when it ends by %s",
    async (finish) => {
      const model = new MockLanguageModelV4({
        doGenerate: async () => says("Le hago un", finish),
      });
      await expect(createSalesReply(model)(input(tools()))).rejects.toThrow();
    },
  );
});

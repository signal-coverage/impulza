import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { createClassifier } from "@/src/adapters/anthropic/classifier";

const answering = (text: string) =>
  new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    }),
  });

describe("createClassifier", () => {
  it("returns the intent, keeping the client text as the user turn", async () => {
    const model = answering('{"result":"OPT_OUT"}');
    await expect(createClassifier(model)("no me escriban")).resolves.toBe(
      "OPT_OUT",
    );
    const [system, user] = model.doGenerateCalls[0].prompt;
    expect(system.role).toBe("system");
    expect(user).toMatchObject({
      role: "user",
      content: [{ type: "text", text: "no me escriban" }],
    });
  });

  it("throws on an answer outside the options", async () => {
    await expect(
      createClassifier(answering('{"result":"BUY"}'))("hola"),
    ).rejects.toThrow();
  });
});

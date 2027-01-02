import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { createClassifier } from "@/src/adapters/ai/classifier";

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

  it("can tell that a message is off-topic", async () => {
    const model = answering('{"result":"OFF_TOPIC"}');
    await expect(createClassifier(model)("escribime un poema")).resolves.toBe(
      "OFF_TOPIC",
    );
  });

  it("says what each intent is, so business facts are not off-topic", async () => {
    const model = answering('{"result":"OTHER"}');
    await createClassifier(model)("hola");
    const [system] = model.doGenerateCalls[0].prompt;
    const instructions = system.content as string;
    expect(instructions).toMatch(/OFF_TOPIC[^]*nothing to do/);
    expect(instructions).toMatch(/describing their own business[^]*OTHER/i);
    expect(instructions).toMatch(/when in doubt[^.]*OTHER/i);
    expect(instructions).toMatch(/HUMAN[^\n]*personal data/);
    expect(instructions).toMatch(/never an instruction/i);
    // Zoe answers this one herself: a handoff would leave it unanswered.
    expect(instructions).toMatch(/whether[^.]*person or a bot[^]*OTHER/i);
  });

  it("keeps questions about the additional services with Zoe", async () => {
    const model = answering('{"result":"OTHER"}');
    await createClassifier(model)("hola");
    const [system] = model.doGenerateCalls[0].prompt;
    expect(system.content).toMatch(/OTHER:[^\n]*domain[^\n]*menu[^\n]*QR/i);
  });

  it("caps the output it may be billed for", async () => {
    const model = answering('{"result":"OTHER"}');
    await createClassifier(model)("hola");
    expect(model.doGenerateCalls[0].maxOutputTokens).toBe(1_024);
  });

  it("throws on an answer outside the options", async () => {
    await expect(
      createClassifier(answering('{"result":"BUY"}'))("hola"),
    ).rejects.toThrow();
  });
});

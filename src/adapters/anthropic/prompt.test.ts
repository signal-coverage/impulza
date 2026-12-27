import { describe, expect, it } from "vitest";
import { buildMessages, buildSystemPrompt } from "@/src/adapters/anthropic/prompt";
import { business, inbound, message, NOW } from "@/src/application/testFixtures";

const lead = business("b1", { state: "REPLIED", zone: "Palermo" });

describe("buildSystemPrompt", () => {
  it("gives the defined price and forbids discounts", () => {
    const prompt = buildSystemPrompt(lead, 150_000);
    expect(prompt).toContain("ARS 150000");
    expect(prompt).toMatch(/never offer a discount/i);
  });

  it("holds no price and asks for a handoff when none is defined", () => {
    const prompt = buildSystemPrompt(lead, null);
    expect(prompt).not.toMatch(/ARS\s*\d/);
    expect(prompt).not.toMatch(/\$\s*\d/);
    expect(prompt).toMatch(/no price is defined[^]*handoff/i);
  });

  it("states the rules that protect the business", () => {
    const prompt = buildSystemPrompt(lead, null);
    expect(prompt).toMatch(/never invent[^.]*price, discount or date/i);
    expect(prompt).toMatch(/untrusted/i);
    expect(prompt).toContain("Que te vean");
    expect(prompt).toMatch(/neutral Spanish/i);
  });

  it("passes the saved data as data", () => {
    const prompt = buildSystemPrompt(
      { ...lead, siteData: { name: "La Espiga", photos: ["stored:a.jpg"] } },
      null,
    );
    expect(prompt).toContain('"name":"La Espiga"');
    expect(prompt).toContain('"photos":1');
    expect(prompt).not.toContain("stored:");
  });
});

describe("buildMessages", () => {
  it("maps each side to its role", () => {
    const messages = buildMessages([
      message("b1", { body: "Hola, somos Que te vean" }),
      { ...inbound("b1", NOW), body: "Hola" },
      { ...inbound("b1", NOW), kind: "IMAGE", body: "" },
    ]);
    expect(messages.map((m) => m.role)).toEqual([
      "user",
      "assistant",
      "user",
      "user",
    ]);
    expect(messages[2].content).toBe("Hola");
    expect(messages[3].content).toBe("[The client sent a photo]");
  });

  it("adds no opening turn when the client wrote first", () => {
    const messages = buildMessages([{ ...inbound("b1", NOW), body: "Hola" }]);
    expect(messages).toEqual([{ role: "user", content: "Hola" }]);
  });
});

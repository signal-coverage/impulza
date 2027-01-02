import { describe, expect, it, vi } from "vitest";
import { createFakeSalesAi } from "@/src/adapters/memory/salesAi";
import {
  business,
  inbound,
  message,
  NOW,
} from "@/src/application/testFixtures";
import { EMAIL_QUESTION } from "@/src/domain/payerEmail";
import type { Business } from "@/src/domain/types";

const ai = createFakeSalesAi();

const tools = () => ({
  saveBusinessData: vi.fn(async () => ""),
  renderPreview: vi.fn(async () => ""),
  createPaymentLink: vi.fn(async () => ""),
  quoteService: vi.fn(async () => ""),
  markOptOut: vi.fn(async () => ""),
  handoff: vi.fn(async () => ""),
});

async function reply(text: string, overrides: Partial<Business> = {}) {
  const agentTools = tools();
  const answer = await ai.reply({
    business: business("b1", { state: "REPLIED", ...overrides }),
    history: [{ ...inbound("b1", NOW), body: text }],
    priceArs: 1,
    findings: [],
    clientWroteFirst: false,
    style: "balanced" as const,
    tools: agentTools,
  });
  return { answer, tools: agentTools };
}

describe("fake sales AI", () => {
  it.each([
    ["No me interesa", "OPT_OUT"],
    ["¿Puedo hablar con una persona?", "HUMAN"],
    ["¿Cuánto sale?", "OTHER"],
  ])("classifies %s", async (text, intent) => {
    expect(await ai.classify(text)).toBe(intent);
  });

  it("makes a sample preview on the first message", async () => {
    const { tools: called } = await reply("Hola, me interesa");
    expect(called.saveBusinessData).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Bakery de muestra" }),
    );
    expect(called.renderPreview).toHaveBeenCalled();
    expect(called.createPaymentLink).not.toHaveBeenCalled();
  });

  it("addresses the client with voseo in the chat and the sample", async () => {
    const { tools: called, answer } = await reply("Hola, me interesa");
    expect(answer).toBe(
      "¡Gracias por responder! Te preparé una muestra de tu página. Zoe, de Impulza",
    );
    expect(called.saveBusinessData).toHaveBeenCalledWith(
      expect.objectContaining({ tagline: "Tu bakery en Palermo" }),
    );
  });

  it("keeps the name already saved", async () => {
    const { tools: called } = await reply("Hola", {
      siteData: { name: "La Espiga" },
    });
    expect(called.saveBusinessData).toHaveBeenCalledWith(
      expect.objectContaining({ name: "La Espiga" }),
    );
  });

  it("creates the payment link once the preview is accepted", async () => {
    const { tools: called, answer } = await reply("Me gusta, quiero pagar", {
      state: "PREVIEW_SENT",
    });
    expect(called.createPaymentLink).toHaveBeenCalled();
    expect(called.renderPreview).not.toHaveBeenCalled();
    expect(answer).toBe(
      "¡Excelente! Te paso el enlace de pago. Zoe, de Impulza",
    );
  });

  it.each(["ana@example.com", "sin mail"])(
    "makes the link once the email question is answered with %j",
    async (said) => {
      const called = tools();
      await ai.reply({
        business: business("b1", { state: "PREVIEW_SENT" }),
        history: [
          message("b1", { kind: "TEXT", body: EMAIL_QUESTION }),
          { ...inbound("b1", NOW), body: said },
        ],
        priceArs: 1,
        findings: [],
        clientWroteFirst: false,
        style: "balanced" as const,
        tools: called,
      });
      expect(called.createPaymentLink).toHaveBeenCalled();
    },
  );

  it("asks what to change otherwise", async () => {
    const { tools: called, answer } = await reply("Mmm", {
      state: "PREVIEW_SENT",
    });
    expect(called.createPaymentLink).not.toHaveBeenCalled();
    expect(answer).toBe(
      "¿Qué te gustaría cambiar de la muestra? Zoe, de Impulza",
    );
  });
});

describe("fake sales AI with invented listings", () => {
  it("uses the listing's name for the sample", async () => {
    const agentTools = tools();
    await createFakeSalesAi(async () => "Panadería La Espiga").reply({
      business: business("b1", { state: "REPLIED" }),
      history: [],
      priceArs: null,
      findings: [],
      clientWroteFirst: false,
      style: "balanced" as const,
      tools: agentTools,
    });
    expect(agentTools.saveBusinessData).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Panadería La Espiga" }),
    );
  });
});

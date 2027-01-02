import { generateText, isStepCount, tool, type LanguageModel } from "ai";
import { z } from "zod";
import { buildMessages, buildSystemPrompt } from "@/src/adapters/ai/prompt";
import type { AgentTools, ReplyInput } from "@/src/ports/salesAi";

export const MAX_STEPS = 6;
/** Of each step, thinking included: far above what a short answer needs. */
export const MAX_OUTPUT_TOKENS = 8_000;

const siteData = z.object({
  name: z.string().optional().describe("Business name"),
  tagline: z.string().optional().describe("Short phrase under the name"),
  description: z.string().optional(),
  services: z.array(z.string()).optional(),
  hours: z.string().optional().describe("Opening hours"),
  address: z.string().optional(),
  whatsapp: z.string().optional().describe("Contact number for the site"),
  category: z.string().optional().describe("Kind of business (rubro)"),
  zone: z.string().optional().describe("Neighbourhood or city"),
});

const nothing = z.object({});

function toolSet(tools: AgentTools) {
  return {
    saveBusinessData: tool({
      description: "Save facts the client told you about their business.",
      inputSchema: siteData,
      execute: (patch) => tools.saveBusinessData(patch),
    }),
    renderPreview: tool({
      description: "Build the private preview page from the saved data.",
      inputSchema: nothing,
      execute: () => tools.renderPreview(),
    }),
    createPaymentLink: tool({
      description: "Create the payment link, once the client accepts.",
      inputSchema: nothing,
      execute: () => tools.createPaymentLink(),
    }),
    markOptOut: tool({
      description: "The client does not want more messages.",
      inputSchema: nothing,
      execute: () => tools.markOptOut(),
    }),
    handoff: tool({
      description: "Pass the chat to a person of Impulza.",
      inputSchema: z.object({ reason: z.string() }),
      execute: ({ reason }) => tools.handoff(reason),
    }),
    quoteService: tool({
      description: "The client asks for or about an additional service.",
      inputSchema: nothing,
      execute: () => tools.quoteService(),
    }),
  };
}

export function createSalesReply(model: LanguageModel) {
  return async ({
    business,
    history,
    priceArs,
    findings,
    clientWroteFirst,
    style,
    tools,
  }: ReplyInput): Promise<string> => {
    const { text, finishReason } = await generateText({
      model,
      instructions: buildSystemPrompt(business, priceArs, findings, {
        clientWroteFirst,
        style,
      }),
      messages: buildMessages(history, business),
      tools: toolSet(tools),
      stopWhen: isStepCount(MAX_STEPS),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
    });
    // A cut, filtered or unfinished answer is not sent.
    if (finishReason !== "stop") {
      throw new Error(`The sales agent did not finish: ${finishReason}`);
    }
    return text;
  };
}

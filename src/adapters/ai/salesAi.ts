import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { createSalesReply } from "@/src/adapters/ai/agent";
import { createClassifier } from "@/src/adapters/ai/classifier";
import type { AiProvider } from "@/src/domain/aiProvider";
import type { SalesAi } from "@/src/ports/salesAi";

/** Each provider writes the replies with one model and classifies with a cheaper one. */
const PROVIDERS: Record<
  AiProvider,
  {
    connect(apiKey: string): (model: string) => LanguageModel;
    reply: string;
    classify: string;
  }
> = {
  anthropic: {
    connect: (apiKey) => createAnthropic({ apiKey }),
    reply: "claude-sonnet-5-6",
    classify: "claude-haiku-5-5",
  },
  openai: {
    connect: (apiKey) => createOpenAI({ apiKey }),
    reply: "gpt-6.2-sol",
    classify: "gpt-6-luna",
  },
  google: {
    connect: (apiKey) => createGoogle({ apiKey }),
    reply: "gemini-3.8-flash",
    classify: "gemini-3.5-flash-lite",
  },
};

export function createSalesAi(provider: AiProvider, apiKey: string): SalesAi {
  const { connect, reply, classify } = PROVIDERS[provider];
  const model = connect(apiKey);
  return {
    reply: createSalesReply(model(reply)),
    classify: createClassifier(model(classify)),
  };
}

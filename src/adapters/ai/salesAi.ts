import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { APICallError, RetryError, type LanguageModel } from "ai";
import { createSalesReply } from "@/src/adapters/ai/agent";
import { createClassifier } from "@/src/adapters/ai/classifier";
import type { AiProvider } from "@/src/domain/aiProvider";
import { TransientAiError } from "@/src/ports/errors";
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

/** Some providers report an empty account as a rate limit: waiting will not help. */
const NO_CREDIT = /insufficient_quota|credits? (are|is) depleted/i;

/**
 * Whether a later try may work: the provider was busy, limiting us, failing or
 * unreachable. The SDK has already tried a few times within seconds.
 */
function isTransient(error: unknown): boolean {
  const last = RetryError.isInstance(error) ? error.lastError : error;
  return (
    APICallError.isInstance(last) &&
    last.isRetryable &&
    !NO_CREDIT.test(`${last.message} ${last.responseBody}`)
  );
}

async function telling<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    throw isTransient(error) ? new TransientAiError(error) : error;
  }
}

export function createSalesAi(provider: AiProvider, apiKey: string): SalesAi {
  const { connect, reply, classify } = PROVIDERS[provider];
  const model = connect(apiKey);
  const write = createSalesReply(model(reply));
  const sort = createClassifier(model(classify));
  return {
    reply: (input) => telling(write(input)),
    classify: (text) => telling(sort(text)),
  };
}

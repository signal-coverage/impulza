import { createAnthropic } from "@ai-sdk/anthropic";
import { createSalesReply } from "@/src/adapters/anthropic/agent";
import { createClassifier } from "@/src/adapters/anthropic/classifier";
import type { SalesAi } from "@/src/ports/salesAi";

const SALES_MODEL = "claude-sonnet-5-6";
const CLASSIFIER_MODEL = "claude-haiku-5-5";

export function createAnthropicSalesAi(apiKey: string): SalesAi {
  const anthropic = createAnthropic({ apiKey });
  return {
    reply: createSalesReply(anthropic(SALES_MODEL)),
    classify: createClassifier(anthropic(CLASSIFIER_MODEL)),
  };
}

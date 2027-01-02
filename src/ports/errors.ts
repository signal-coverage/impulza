/** A service needed in production has no credentials. */
export class NotConfiguredError extends Error {
  constructor(readonly service: string) {
    super(`${service} is not configured`);
    this.name = "NotConfiguredError";
  }
}

/** The AI provider failed in a way a later try may not: busy, down, unreachable. */
export class TransientAiError extends Error {
  constructor(cause: unknown) {
    super("The AI provider is not answering for now", { cause });
    this.name = "TransientAiError";
  }
}

/** A service needed in production has no credentials. */
export class NotConfiguredError extends Error {
  constructor(readonly service: string) {
    super(`${service} is not configured`);
    this.name = "NotConfiguredError";
  }
}

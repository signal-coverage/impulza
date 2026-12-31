/** Whether PostgreSQL refused with this code, however deep the driver put it. */
export function hasSqlState(error: unknown, state: string): boolean {
  for (let cause = error; cause instanceof Object;) {
    const { sqlState, cause: next } = cause as {
      sqlState?: unknown;
      cause?: unknown;
    };
    if (sqlState === state) return true;
    cause = next;
  }
  return false;
}

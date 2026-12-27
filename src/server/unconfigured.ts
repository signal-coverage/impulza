import { NotConfiguredError } from "@/src/ports/errors";

/** A port whose every method rejects, for a service without credentials. */
export function unconfigured<T extends object>(service: string): T {
  return new Proxy({} as T, {
    get(_, property) {
      // Not a thenable: awaiting the port itself must not reject.
      if (property === "then") return undefined;
      return async () => {
        throw new NotConfiguredError(service);
      };
    },
  });
}

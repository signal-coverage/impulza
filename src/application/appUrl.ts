import { NotConfiguredError } from "@/src/ports/errors";

/** Base of the links sent to clients, without a trailing slash. */
export function appBaseUrl(env: {
  production: boolean;
  appUrl?: string;
}): string {
  // A link to localhost would reach a client broken.
  if (env.production && !env.appUrl) {
    throw new NotConfiguredError("App URL (APP_URL)");
  }
  return (env.appUrl ?? "http://localhost:3000").replace(/\/+$/, "");
}

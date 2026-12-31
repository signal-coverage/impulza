import type { ServiceKey } from "@/src/domain/serviceKey";
import { keysStillNeeded } from "@/src/domain/setup";
import type { Settings } from "@/src/domain/types";
import { getContainer, type Container } from "@/src/server/container";

/**
 * The keys this user has to save before the panel opens to them. None where
 * none can be saved (demo mode, no or a bad SECRETS_MASTER_KEY, no table):
 * nobody is sent to a setup they cannot complete.
 */
export function keysToSetUp(
  { demo, keys }: Pick<Container, "demo" | "keys">,
  { aiProvider }: Pick<Settings, "aiProvider">,
): ServiceKey[] {
  return demo || keys.blocked !== null
    ? []
    : keysStillNeeded(aiProvider, keys.saved);
}

/**
 * Whether the panel leads to the setup. Not when that cannot be read: the panel
 * says itself what fails.
 */
export async function setupDue(
  services: () => Promise<
    Pick<Container, "demo" | "keys" | "store">
  > = getContainer,
): Promise<boolean> {
  try {
    const container = await services();
    const settings = await container.store.getSettings();
    return keysToSetUp(container, settings).length > 0;
  } catch (error) {
    console.warn("Could not tell whether the setup is done", error);
    return false;
  }
}

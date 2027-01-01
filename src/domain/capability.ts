/**
 * What the app can do with a user's keys and the deployment's WhatsApp, and how
 * to say that one of those is turned off for lack of them.
 */
import { keyLabel, SERVICE_KEYS } from "@/src/domain/serviceKey";

export const CAPABILITIES = [
  "search",
  "send",
  "reply",
  "payments",
  "templates",
  "alerts",
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/** For each, the keys or variables still to be set. Empty when it works. */
export type Missing = Record<Capability, string[]>;

const OFF: Record<Capability, string> = {
  search: "Searching businesses is off",
  send: "Sending messages is off",
  reply: "Zoe does not answer",
  payments: "Payment links are off",
  templates: "Templates cannot be listed or edited",
  alerts: "Email alerts are off",
};

const list = (names: string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : names.join("");

/** What only the deployment sets: there is nowhere in the app to add it. */
export const setByDeployment = (names: string[]) =>
  names.filter((name) => !(SERVICE_KEYS as readonly string[]).includes(name));

/**
 * What is off and why, without saying where to fix it. What the deployment
 * lacks is said first: typing a key would not turn the thing on.
 */
export function missingText(capability: Capability, names: string[]) {
  const theirs = setByDeployment(names);
  const why =
    theirs.length === 0
      ? `add ${list(names.map(keyLabel))}`
      : theirs.some((name) => name.startsWith("WHATSAPP_"))
        ? "WhatsApp is not set up in this deployment"
        : theirs.includes("DATABASE_URL")
          ? "the deployment has no database"
          : "the deployment is not set up for it";
  return `${OFF[capability]}: ${why}`;
}

export const missingMessage = (capability: Capability, names: string[]) =>
  `${missingText(capability, names)}${setByDeployment(names).length === 0 ? " in Settings > Services" : ""}.`;

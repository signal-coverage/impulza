/**
 * The environment of one user: the deployment's variables, plus the keys they
 * typed in the app. Only the owner may fall back to a deployment variable.
 */
import {
  createSecretBox,
  parseMasterKey,
} from "@/src/adapters/crypto/secretBox";
import {
  keyProblem,
  SERVICE_KEYS,
  type KeyProblem,
  type ServiceKey,
} from "@/src/domain/serviceKey";
import { OWNER_USER_ID } from "@/src/domain/user";
import type { SealedSecret, SecretStore } from "@/src/ports/secrets";
import { envKey, type Env, type EnvKey } from "@/src/server/env";

const KEY_VERSION = 1;

/** The deployment's variables that are the owner's own, not the app's. */
const OWNERS: EnvKey[] = [
  ...SERVICE_KEYS.map(envKey),
  // Not typed in the app: Settings > Templates chooses them.
  "whatsappTemplateName",
  "whatsappTemplateLanguage",
];

export interface UserKeys {
  /** Why nothing can be saved, or null. */
  blocked: string | null;
  /** Which keys are saved, and what is wrong with each. Never their values. */
  saved: ReadonlyMap<ServiceKey, KeyProblem | null>;
  save(name: ServiceKey, value: string): Promise<void>;
  remove(name: ServiceKey): Promise<void>;
}

/** Saving or removing is not possible. The message is for the panel. */
export class KeyStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeyStorageError";
  }
}

const NO_DEMO =
  "Demo mode uses sample data and fake services, so keys are not saved here.";
const NO_DATABASE = "Keys are saved in the database: set DATABASE_URL first.";
const NO_TABLE =
  "The database has no place for keys yet: run its migration first.";
const NO_MASTER_KEY =
  "SECRETS_MASTER_KEY is not set in the deployment, so its variables are used. Add it and redeploy to save keys here.";
const BAD_MASTER_KEY =
  "SECRETS_MASTER_KEY is not valid: it must be 32 random bytes written in base64.";

const isServiceKey = (name: string): name is ServiceKey =>
  (SERVICE_KEYS as readonly string[]).includes(name);

export function openUserKeys({
  platform,
  userId,
  secrets,
  sealed,
}: {
  platform: Env;
  userId: string;
  /** Null without a database. */
  secrets: SecretStore | null;
  /** Their saved keys. Null when the database cannot hold them yet. */
  sealed: SealedSecret[] | null;
}): { env: Env; keys: UserKeys } {
  const env: Env = { ...platform };
  if (userId !== OWNER_USER_ID) {
    for (const key of OWNERS) delete env[key];
  }

  const masterKey = parseMasterKey(platform.secretsMasterKey ?? "");
  const box = masterKey && createSecretBox(masterKey);
  const saved = new Map<ServiceKey, KeyProblem | null>();
  const unreadable: ServiceKey[] = [];
  for (const { name, value, keyVersion } of sealed ?? []) {
    if (!isServiceKey(name)) continue;
    if (!platform.secretsMasterKey) {
      // As before there were saved keys: the variables apply.
      saved.set(name, "NO_MASTER_KEY");
      continue;
    }
    const plain =
      keyVersion === KEY_VERSION ? box?.open(userId, name, value) : null;
    if (plain) {
      env[envKey(name)] = plain;
      saved.set(name, null);
    } else {
      // No fallback: the variable may be what this value replaced.
      delete env[envKey(name)];
      saved.set(name, "UNREADABLE");
      unreadable.push(name);
    }
  }
  if (unreadable.length > 0) {
    console.warn(
      `Saved keys cannot be read, check SECRETS_MASTER_KEY: ${unreadable.join(", ")}`,
    );
  }

  const noStorage = !secrets
    ? !platform.production && !platform.googlePlacesApiKey
      ? NO_DEMO
      : NO_DATABASE
    : sealed === null
      ? NO_TABLE
      : null;
  const blocked =
    noStorage ??
    (box ? null : platform.secretsMasterKey ? BAD_MASTER_KEY : NO_MASTER_KEY);

  return {
    env,
    keys: {
      blocked,
      saved,
      async save(name, value) {
        if (blocked || !secrets || !box) {
          throw new KeyStorageError(blocked ?? NO_DATABASE);
        }
        const problem = keyProblem(name, value);
        if (problem) throw new KeyStorageError(problem);
        await secrets.put({
          name,
          value: box.seal(userId, name, value),
          keyVersion: KEY_VERSION,
        });
      },
      // Removing needs no master key: it is a way out of a lost one.
      async remove(name) {
        if (noStorage || !secrets) {
          throw new KeyStorageError(noStorage ?? NO_DATABASE);
        }
        await secrets.remove(name);
      },
    },
  };
}

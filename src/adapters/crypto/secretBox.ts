/**
 * AES-256-GCM for the keys users type in the app. Each value is bound to its
 * user and name, so a row copied elsewhere does not open.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const FORMAT = "v1";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** The master key written in base64, or null when that is not what it is. */
export function parseMasterKey(value: string): Buffer | null {
  if (!/^[A-Za-z0-9+/]{43}=?$/.test(value)) return null;
  const key = Buffer.from(value, "base64");
  return key.length === KEY_BYTES ? key : null;
}

export interface SecretBox {
  seal(userId: string, name: string, plain: string): string;
  /** Null when this key cannot read it: another one, or a changed value. */
  open(userId: string, name: string, sealed: string): string | null;
}

const boundTo = (userId: string, name: string) =>
  Buffer.from(JSON.stringify([userId, name]));

export function createSecretBox(masterKey: Buffer): SecretBox {
  return {
    seal(userId, name, plain) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(ALGORITHM, masterKey, iv);
      cipher.setAAD(boundTo(userId, name));
      const data = Buffer.concat([
        cipher.update(plain, "utf8"),
        cipher.final(),
      ]);
      return [
        FORMAT,
        ...[iv, cipher.getAuthTag(), data].map((p) => p.toString("base64")),
      ].join(".");
    },

    open(userId, name, sealed) {
      const [format, ...parts] = sealed.split(".");
      if (format !== FORMAT || parts.length !== 3) return null;
      const [iv, tag, data] = parts.map((p) => Buffer.from(p, "base64"));
      try {
        // A shortened tag would be far easier to forge.
        const decipher = createDecipheriv(ALGORITHM, masterKey, iv, {
          authTagLength: TAG_BYTES,
        });
        decipher.setAAD(boundTo(userId, name));
        decipher.setAuthTag(tag);
        return Buffer.concat([
          decipher.update(data),
          decipher.final(),
        ]).toString("utf8");
      } catch {
        return null;
      }
    },
  };
}

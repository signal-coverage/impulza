import { createHmac, timingSafeEqual } from "node:crypto";

const HEADER = /^sha256=([0-9a-f]{64})$/i;

/** Checks X-Hub-Signature-256 over the raw request body. */
export function verifyMetaSignature(
  body: Uint8Array,
  header: string | null,
  appSecret: string,
): boolean {
  const received = HEADER.exec(header ?? "")?.[1];
  if (!received) return false;
  const expected = createHmac("sha256", appSecret).update(body).digest();
  return timingSafeEqual(Buffer.from(received, "hex"), expected);
}

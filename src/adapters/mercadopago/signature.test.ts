import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyMercadoPagoSignature } from "@/src/adapters/mercadopago/signature";

const secret = "mp-secret";
const sign = (manifest: string, key = secret) =>
  `ts=1700000000,v1=${createHmac("sha256", key).update(manifest).digest("hex")}`;

const manifest = "id:abc123;request-id:req-1;ts:1700000000;";
const valid = {
  signature: sign(manifest),
  requestId: "req-1",
  dataId: "ABC123",
  secret,
};

describe("verifyMercadoPagoSignature", () => {
  it("accepts the HMAC of the lowercased id, request id and ts", () => {
    expect(verifyMercadoPagoSignature(valid)).toBe(true);
  });

  it.each([
    ["another secret", { signature: sign(manifest, "nope") }],
    ["another payment", { dataId: "999" }],
    ["another request", { requestId: "req-2" }],
    ["no signature", { signature: null }],
    ["a malformed signature", { signature: "v1=zz" }],
    ["no payment id", { dataId: null }],
  ])("rejects %s", (_, change) => {
    expect(verifyMercadoPagoSignature({ ...valid, ...change })).toBe(false);
  });
});

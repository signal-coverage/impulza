import { WebhookSignatureValidator } from "mercadopago";

/**
 * HMAC-SHA256 of `id:{data.id};request-id:{x-request-id};ts:{ts};` against the
 * `v1` of `x-signature`, with the SDK's validator.
 */
export function verifyMercadoPagoSignature(input: {
  signature: string | null;
  requestId: string | null;
  dataId: string | null;
  secret: string;
}): boolean {
  // Without an id the signature would not cover which payment it is about.
  if (!input.dataId) return false;
  try {
    WebhookSignatureValidator.validate({
      xSignature: input.signature,
      xRequestId: input.requestId,
      dataId: input.dataId.toLowerCase(),
      secret: input.secret,
    });
    return true;
  } catch {
    return false;
  }
}

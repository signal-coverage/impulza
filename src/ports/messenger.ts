import type { TemplateRef } from "@/src/domain/types";

export type SendFailure = "NOT_ON_WHATSAPP" | "TRANSIENT" | "REJECTED";

export type SendResult =
  { ok: true; externalId: string } | { ok: false; reason: SendFailure };

/**
 * WhatsApp. A failed result means the message was not sent. A send throws
 * when the outcome is unknown (network or server error): it may have left.
 */
export interface Messenger {
  sendTemplate(
    to: string,
    template: TemplateRef,
    params: [string],
  ): Promise<SendResult>;
  sendText(to: string, body: string): Promise<SendResult>;
  downloadMedia(id: string): Promise<{ bytes: Uint8Array; mime: string }>;
}

import { normalizeArPhone } from "@/src/domain/phone";

/** A WhatsApp id (digits, no plus) in the format phones are stored in. */
export function senderPhone(waId: string): string {
  return normalizeArPhone(waId) ?? `+${waId.replace(/\D/g, "")}`;
}

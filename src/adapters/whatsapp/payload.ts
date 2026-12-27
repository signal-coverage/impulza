import type { DeliveryFailure } from "@/src/application/recordDeliveryFailure";
import type { InboundMessage } from "@/src/application/receiveMessage";

interface ApiMessage {
  from?: string;
  id?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: {
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  image?: { id?: string; caption?: string };
}

interface ApiStatus {
  id?: string;
  status?: string;
  recipient_id?: string;
  errors?: Array<{ code?: number }>;
}

interface ApiValue {
  messages?: ApiMessage[];
  statuses?: ApiStatus[];
}

const NOT_ON_WHATSAPP = 131026;
// Nothing the client is saying.
const IGNORED = new Set(["reaction", "system", "unsupported", "unknown"]);

const list = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];

function toInbound(message: ApiMessage): InboundMessage | null {
  const { from, id, type, timestamp } = message;
  if (!from || !id || !type || IGNORED.has(type)) return null;
  const sentAt = new Date(Number(timestamp) * 1000);
  const base = {
    from,
    externalId: id,
    ...(Number.isNaN(sentAt.getTime()) ? {} : { sentAt }),
  };

  if (type === "image") {
    return {
      ...base,
      kind: "IMAGE",
      body: message.image?.caption ?? "",
      mediaId: message.image?.id,
    };
  }
  const text =
    message.text?.body ??
    message.button?.text ??
    message.interactive?.button_reply?.title ??
    message.interactive?.list_reply?.title;
  // Audio, video and the like: the owner still sees that something arrived.
  return { ...base, kind: "TEXT", body: text ?? `[${type}]` };
}

function toFailure(status: ApiStatus): DeliveryFailure | null {
  const { id, recipient_id: recipient, errors } = status;
  if (status.status !== "failed" || !id || !recipient) return null;
  const unreachable = errors?.some((error) => error.code === NOT_ON_WHATSAPP);
  return {
    externalId: id,
    recipient,
    reason: unreachable ? "NOT_ON_WHATSAPP" : "OTHER",
  };
}

/** Client messages and failed deliveries of a Cloud API webhook body. */
export function parseWhatsAppPayload(payload: unknown): {
  messages: InboundMessage[];
  failures: DeliveryFailure[];
} {
  const values = list<{ changes?: unknown }>(
    (payload as { entry?: unknown } | null)?.entry,
  )
    .flatMap((entry) => list<{ value?: ApiValue }>(entry.changes))
    .map((change) => change.value ?? {});

  return {
    messages: values
      .flatMap((value) => list<ApiMessage>(value.messages))
      .map(toInbound)
      .filter((message) => message !== null),
    failures: values
      .flatMap((value) => list<ApiStatus>(value.statuses))
      .map(toFailure)
      .filter((failure) => failure !== null),
  };
}

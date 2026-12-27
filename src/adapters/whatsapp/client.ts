import type { Messenger, SendFailure, SendResult } from "@/src/ports/messenger";

const BASE_URL = "https://graph.facebook.com/v26.0";
const TIMEOUT_MS = 15_000;
const NOT_ON_WHATSAPP = 131026;
// Rate and throughput limits: the same message can be sent later.
const TRANSIENT_CODES = new Set([4, 80007, 130429, 131048, 131056]);

export interface WhatsAppConfig {
  token: string;
  phoneNumberId: string;
  templateName: string;
  templateLanguage: string;
}

function failureFor(status: number, code: number | undefined): SendFailure {
  if (code === NOT_ON_WHATSAPP) return "NOT_ON_WHATSAPP";
  if (status === 429 || TRANSIENT_CODES.has(code ?? -1)) return "TRANSIENT";
  return "REJECTED";
}

export function createWhatsAppClient(
  config: WhatsAppConfig,
  fetchFn: typeof fetch = fetch,
): Messenger {
  const authorization = `Bearer ${config.token}`;
  const get = async (url: string) => {
    const response = await fetchFn(url, {
      headers: { Authorization: authorization },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`WhatsApp media download failed: ${response.status}`);
    }
    return response;
  };

  const send = async (to: string, message: object): Promise<SendResult> => {
    const response = await fetchFn(
      `${BASE_URL}/${config.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: authorization,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: to.replace(/\D/g, ""),
          ...message,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    // A server error says nothing about whether the message left.
    if (response.status >= 500) {
      throw new Error(`WhatsApp send failed: ${response.status}`);
    }
    const data: {
      messages?: Array<{ id?: string }>;
      error?: { code?: number };
    } = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.warn("WhatsApp refused a message", response.status, data.error);
      return {
        ok: false,
        reason: failureFor(response.status, data.error?.code),
      };
    }
    const externalId = data.messages?.[0]?.id;
    if (!externalId) throw new Error("WhatsApp answered without a message id");
    return { ok: true, externalId };
  };

  return {
    sendTemplate: (to, params) =>
      send(to, {
        type: "template",
        template: {
          name: config.templateName,
          language: { code: config.templateLanguage },
          components: [
            {
              type: "body",
              parameters: params.map((text) => ({ type: "text", text })),
            },
          ],
        },
      }),

    sendText: (to, body) =>
      send(to, { type: "text", text: { body, preview_url: true } }),

    async downloadMedia(id) {
      const info: { url?: string; mime_type?: string } = await (
        await get(`${BASE_URL}/${encodeURIComponent(id)}`)
      ).json();
      if (!info.url) throw new Error("WhatsApp media has no URL");
      const media = await get(info.url);
      return {
        bytes: new Uint8Array(await media.arrayBuffer()),
        mime: info.mime_type ?? "application/octet-stream",
      };
    },
  };
}

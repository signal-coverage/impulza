import { describe, expect, it } from "vitest";
import { parseWhatsAppPayload } from "@/src/adapters/whatsapp/payload";

const payload = (value: object) => ({
  object: "whatsapp_business_account",
  entry: [{ id: "waba", changes: [{ field: "messages", value }] }],
});

const message = (id: string, type: string, extra: object = {}) => ({
  from: "5491123456789",
  id,
  timestamp: "1798383600",
  type,
  ...extra,
});

const parsedMessage = (id: string, extra: object) => ({
  from: "5491123456789",
  externalId: id,
  sentAt: new Date("2026-12-27T15:00:00Z"),
  ...extra,
});

describe("parseWhatsAppPayload", () => {
  it("reads text, button and image messages", () => {
    const { messages } = parseWhatsAppPayload(
      payload({
        messages: [
          message("w1", "text", { text: { body: "Hola" } }),
          message("w2", "button", { button: { text: "Me interesa" } }),
          message("w3", "interactive", {
            interactive: { button_reply: { title: "Sí" } },
          }),
          message("w4", "image", {
            image: { id: "m1", caption: "El local" },
          }),
          message("w5", "image", { image: { id: "m2" } }),
        ],
      }),
    );
    expect(messages).toEqual([
      parsedMessage("w1", { kind: "TEXT", body: "Hola" }),
      parsedMessage("w2", { kind: "TEXT", body: "Me interesa" }),
      parsedMessage("w3", { kind: "TEXT", body: "Sí" }),
      parsedMessage("w4", { kind: "IMAGE", body: "El local", mediaId: "m1" }),
      parsedMessage("w5", { kind: "IMAGE", body: "", mediaId: "m2" }),
    ]);
  });

  it("keeps a note of what it cannot read and skips reactions", () => {
    const { messages } = parseWhatsAppPayload(
      payload({
        messages: [
          message("w1", "audio"),
          message("w2", "reaction"),
          message("w3", "system"),
          message("w4", "unsupported"),
        ],
      }),
    );
    expect(messages).toEqual([
      parsedMessage("w1", { kind: "TEXT", body: "[audio]" }),
    ]);
  });

  it("reports only failed deliveries", () => {
    const status = (id: string, state: string, code?: number) => ({
      id,
      status: state,
      recipient_id: "5491123456789",
      errors: code ? [{ code }] : undefined,
    });
    const { failures } = parseWhatsAppPayload(
      payload({
        statuses: [
          status("w1", "delivered"),
          status("w2", "failed", 131026),
          status("w3", "failed", 131049),
        ],
      }),
    );
    expect(failures).toEqual([
      {
        externalId: "w2",
        recipient: "5491123456789",
        reason: "NOT_ON_WHATSAPP",
      },
      { externalId: "w3", recipient: "5491123456789", reason: "OTHER" },
    ]);
  });

  it.each([
    null,
    42,
    {},
    { entry: "x" },
    { entry: [{}] },
    payload({ messages: [{ type: "text" }], statuses: [{}] }),
  ])("ignores a malformed payload: %j", (input) => {
    expect(parseWhatsAppPayload(input)).toEqual({
      messages: [],
      failures: [],
    });
  });
});

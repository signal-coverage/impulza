import { describe, expect, it, vi } from "vitest";
import { createWhatsAppClient } from "@/src/adapters/whatsapp/client";

const config = {
  token: "secret-token",
  phoneNumberId: "123",
  templateName: "presentacion",
  templateLanguage: "es_AR",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const accepted = () => json({ messages: [{ id: "wamid.1" }] });

function setup(...responses: Array<() => Response>) {
  const fetchFn = vi.fn<typeof fetch>();
  for (const response of responses) {
    fetchFn.mockImplementationOnce(async () => response());
  }
  return { fetchFn, client: createWhatsAppClient(config, fetchFn) };
}

const sentBody = (fetchFn: ReturnType<typeof setup>["fetchFn"]) =>
  JSON.parse(String(fetchFn.mock.calls[0][1]?.body));

describe("WhatsApp client", () => {
  it("sends the template with its two parameters", async () => {
    const { client, fetchFn } = setup(accepted);
    expect(
      await client.sendTemplate("+5491123456789", ["La Espiga", "Detalle."]),
    ).toEqual({ ok: true, externalId: "wamid.1" });

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v26.0/123/messages");
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        Authorization: "Bearer secret-token",
        "Content-Type": "application/json",
      },
    });
    expect(sentBody(fetchFn)).toEqual({
      messaging_product: "whatsapp",
      to: "5491123456789",
      type: "template",
      template: {
        name: "presentacion",
        language: { code: "es_AR" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "La Espiga" },
              { type: "text", text: "Detalle." },
            ],
          },
        ],
      },
    });
  });

  it("sends free text", async () => {
    const { client, fetchFn } = setup(accepted);
    await client.sendText("+5491123456789", "Hola");
    expect(sentBody(fetchFn)).toEqual({
      messaging_product: "whatsapp",
      to: "5491123456789",
      type: "text",
      text: { body: "Hola", preview_url: true },
    });
  });

  it.each([
    [400, 131026, "NOT_ON_WHATSAPP"],
    [400, 130429, "TRANSIENT"],
    [429, 0, "TRANSIENT"],
    [400, 131047, "REJECTED"],
    [401, 190, "REJECTED"],
  ])("maps status %i with code %i to %s", async (status, code, reason) => {
    const { client } = setup(() => json({ error: { code } }, status));
    expect(await client.sendText("+5491123456789", "Hola")).toEqual({
      ok: false,
      reason,
    });
  });

  it.each([
    ["a server error", () => json({ error: { code: 131000 } }, 500)],
    ["an accepted answer without an id", () => json({})],
    [
      "a network failure",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("throws on %s: the outcome is unknown", async (_, response) => {
    const { client } = setup(response);
    await expect(client.sendText("+5491123456789", "Hola")).rejects.toThrow();
  });

  it("downloads media through its temporary URL", async () => {
    const { client, fetchFn } = setup(
      () => json({ url: "https://lookaside.example/x", mime_type: "image/png" }),
      () => new Response(new Uint8Array([1, 2, 3])),
    );
    expect(await client.downloadMedia("media/1")).toEqual({
      bytes: new Uint8Array([1, 2, 3]),
      mime: "image/png",
    });
    expect(fetchFn.mock.calls[0][0]).toBe(
      "https://graph.facebook.com/v26.0/media%2F1",
    );
    expect(fetchFn.mock.calls[1][0]).toBe("https://lookaside.example/x");
    expect(fetchFn.mock.calls[1][1]?.headers).toMatchObject({
      Authorization: "Bearer secret-token",
    });
  });

  it("throws when media cannot be downloaded", async () => {
    const { client } = setup(() => json({}, 404));
    await expect(client.downloadMedia("gone")).rejects.toThrow("404");
  });
});

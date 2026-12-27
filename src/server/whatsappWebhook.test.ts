import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  business,
  message,
  outreach,
} from "@/src/application/testFixtures";
import { readEnv } from "@/src/server/env";
import {
  receiveWebhook,
  verifyWebhook,
} from "@/src/server/whatsappWebhook";

const env = readEnv({
  WHATSAPP_VERIFY_TOKEN: "verify-me",
  WHATSAPP_APP_SECRET: "app-secret",
});
const unconfigured = readEnv({});

const setup = () => ({
  ...outreach({
    businesses: [business("b1", { state: "CONTACTED" })],
    messages: [message("b1", { externalId: "wamid.out" })],
  }),
  env,
  jobs: {
    inboundMessage: vi.fn(async () => {}),
    deliverOrder: vi.fn(async () => {}),
  },
});

const url = (query: string) =>
  `https://crm.example.com/api/webhooks/whatsapp?${query}`;
const subscribe = (token: string) =>
  new Request(
    url(`hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=12345`),
  );

function post(value: object | string, secret = "app-secret") {
  const body =
    typeof value === "string"
      ? value
      : JSON.stringify({ entry: [{ changes: [{ value }] }] });
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  return new Request(url(""), {
    method: "POST",
    body,
    headers: { "X-Hub-Signature-256": `sha256=${signature}` },
  });
}

const reply = {
  messages: [
    {
      from: "5491123456789",
      id: "wamid.in",
      type: "text",
      text: { body: "¿Cuánto sale? ¡Contame!" },
    },
  ],
};

describe("verifyWebhook", () => {
  it("echoes the challenge for the right token", async () => {
    const response = verifyWebhook(env, subscribe("verify-me"));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("12345");
  });

  it("refuses a wrong token", () => {
    expect(verifyWebhook(env, subscribe("nope")).status).toBe(403);
  });

  it("is unavailable without a verify token", () => {
    expect(verifyWebhook(unconfigured, subscribe("")).status).toBe(503);
  });
});

describe("receiveWebhook", () => {
  it("records a signed client message", async () => {
    const deps = setup();
    expect((await receiveWebhook(deps, post(reply))).status).toBe(200);
    expect((await deps.store.listMessages()).at(-1)).toMatchObject({
      direction: "IN",
      body: "¿Cuánto sale? ¡Contame!",
    });
    expect((await deps.store.getBusiness("b1"))?.state).toBe("REPLIED");
  });

  it("records a redelivered message once", async () => {
    const deps = setup();
    await receiveWebhook(deps, post(reply));
    expect((await receiveWebhook(deps, post(reply))).status).toBe(200);
    expect(await deps.store.listMessages()).toHaveLength(2);
  });

  it("marks a number that is not on WhatsApp", async () => {
    const deps = setup();
    await receiveWebhook(
      deps,
      post({
        statuses: [
          {
            id: "wamid.out",
            status: "failed",
            recipient_id: "5491123456789",
            errors: [{ code: 131026 }],
          },
        ],
      }),
    );
    expect((await deps.store.getBusiness("b1"))?.state).toBe("UNREACHABLE");
  });

  it("answers 401 to a bad signature and records nothing", async () => {
    const deps = setup();
    const response = await receiveWebhook(deps, post(reply, "wrong"));
    expect(response.status).toBe(401);
    expect(await deps.store.listMessages()).toHaveLength(1);
  });

  it("answers 400 to a signed body that is not JSON", async () => {
    expect((await receiveWebhook(setup(), post("nope"))).status).toBe(400);
  });

  it("is unavailable without the app secret", async () => {
    const deps = { ...setup(), env: unconfigured };
    expect((await receiveWebhook(deps, post(reply))).status).toBe(503);
  });
});

describe("receiveWebhook and the sales agent", () => {
  const inboundId = async (deps: ReturnType<typeof setup>) =>
    (await deps.store.findMessageByExternalId("wamid.in"))!.id;

  it("queues a reply for a new client message", async () => {
    const deps = setup();
    await receiveWebhook(deps, post(reply));
    expect(deps.jobs.inboundMessage.mock.calls).toEqual([
      ["b1", await inboundId(deps)],
    ]);
  });

  it("queues it again on redelivery while it is unanswered", async () => {
    const deps = setup();
    deps.jobs.inboundMessage.mockRejectedValueOnce(new Error("queue down"));
    await expect(receiveWebhook(deps, post(reply))).rejects.toThrow();
    await receiveWebhook(deps, post(reply));
    expect(deps.jobs.inboundMessage).toHaveBeenCalledTimes(2);
  });

  it("queues nothing for a redelivery already answered", async () => {
    const deps = setup();
    await receiveWebhook(deps, post(reply));
    await deps.store.updateMessage(await inboundId(deps), {
      status: "HANDLED",
    });
    await receiveWebhook(deps, post(reply));
    expect(deps.jobs.inboundMessage).toHaveBeenCalledTimes(1);
  });

  it("queues nothing while the owner holds the chat", async () => {
    const deps = setup();
    await deps.store.updateBusiness("b1", { handoff: true });
    await receiveWebhook(deps, post(reply));
    await receiveWebhook(deps, post(reply));
    expect(deps.jobs.inboundMessage).not.toHaveBeenCalled();
  });
});

/**
 * The code that runs with no signed-in user acts for the owner: once their keys
 * are typed in the app and gone from the deployment, it has to read them.
 */
import { createHmac, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as trpcGet, POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { GET as inngestGet } from "@/app/api/inngest/route";
import { POST as mercadoPagoPost } from "@/app/api/webhooks/mercadopago/route";
import {
  GET as whatsappGet,
  POST as whatsappPost,
} from "@/app/api/webhooks/whatsapp/route";
import { GET as previewGet } from "@/app/p/[token]/route";
import {
  prisma,
  startPostgres,
  type TestPostgres,
} from "@/src/adapters/prisma/testDatabase";
import { getContainer, type Container } from "@/src/server/container";
import { inngestEndpoint } from "@/src/server/jobs";

const session = vi.hoisted(() => ({ userId: "user_owner" }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: session.userId }),
}));
// Only meaningful inside a Next.js request.
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/src/server/jobs", () => ({
  inngestEndpoint: vi.fn(async () => new Response()),
}));

let postgres: TestPostgres;

const dropContainers = async () => {
  const cache = globalThis as { impulza?: { close(): Promise<void> } };
  await cache.impulza?.close();
  delete cache.impulza;
};

beforeAll(async () => {
  postgres = await startPostgres();
  await prisma(postgres.url, "db", "init");
  await dropContainers();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("DATABASE_URL", postgres.url);
  vi.stubEnv("SECRETS_MASTER_KEY", randomBytes(32).toString("base64"));
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk");
  vi.stubEnv("CLERK_SECRET_KEY", "sk");
  vi.stubEnv("OWNER_CLERK_USER_ID", "user_owner");
  // WhatsApp is the deployment's, for everyone.
  vi.stubEnv("WHATSAPP_TOKEN", "shared-token");
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "111");
  vi.stubEnv("WHATSAPP_BUSINESS_ACCOUNT_ID", "222");
  vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "shared-verify");
  vi.stubEnv("WHATSAPP_APP_SECRET", "shared-app-secret");
  // Removed from the deployment.
  for (const name of [
    "MERCADOPAGO_ACCESS_TOKEN",
    "MERCADOPAGO_WEBHOOK_SECRET",
  ]) {
    vi.stubEnv(name, "");
  }
  const { keys } = await getContainer();
  await keys.save("MERCADOPAGO_ACCESS_TOKEN", "saved-token");
  await keys.save("MERCADOPAGO_WEBHOOK_SECRET", "saved-mp-secret");
}, 120_000);

afterAll(async () => {
  await dropContainers();
  vi.unstubAllEnvs();
  await postgres?.stop();
});

const hmac = (secret: string, data: string) =>
  createHmac("sha256", secret).update(data).digest("hex");

describe("with the keys only in the database", () => {
  it("answers Meta's check of the webhook", async () => {
    const check = (token: string) =>
      whatsappGet(
        new Request(
          `https://x/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=42`,
        ),
      );
    const response = await check("shared-verify");
    expect([response.status, await response.text()]).toEqual([200, "42"]);
    expect((await check("other")).status).toBe(403);
  });

  it("checks the signature of a WhatsApp message", async () => {
    const send = (secret: string) =>
      whatsappPost(
        new Request("https://x/api/webhooks/whatsapp", {
          method: "POST",
          body: "{}",
          headers: { "X-Hub-Signature-256": `sha256=${hmac(secret, "{}")}` },
        }),
      );
    expect((await send("shared-app-secret")).status).toBe(200);
    expect((await send("other")).status).toBe(401);
  });

  it("checks the signature of a Mercado Pago notification", async () => {
    // Neither an order nor a chargeback: nothing is asked of Mercado Pago.
    const notify = (secret: string) =>
      mercadoPagoPost(
        new Request(
          "https://x/api/webhooks/mercadopago?data.id=abc&type=other",
          {
            method: "POST",
            headers: {
              "x-signature": `ts=1700000000,v1=${hmac(secret, "id:abc;request-id:r;ts:1700000000;")}`,
              "x-request-id": "r",
            },
          },
        ),
      );
    expect((await notify("saved-mp-secret")).status).toBe(200);
    expect((await notify("other")).status).toBe(401);
  });

  it("runs the background jobs with them", async () => {
    await inngestGet(new Request("https://x/api/inngest"));
    const [[container]] = vi.mocked(inngestEndpoint).mock.calls as unknown as [
      [Container],
    ];
    expect(container.env.mercadoPagoAccessToken).toBe("saved-token");
  });

  it("serves a public preview", async () => {
    const { store } = await getContainer();
    await store.insertPreview({
      token: "t1",
      businessId: "b1",
      data: {
        name: "La Espiga",
        tagline: "",
        description: "",
        services: [],
        hours: "",
        address: "",
        whatsapp: "",
        photos: [],
        category: "bakery",
      },
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const response = await previewGet(new Request("https://x/p/t1"), {
      params: Promise.resolve({ token: "t1" }),
    });
    expect(response.status).toBe(200);
  });

  it("tells the panel they are saved, never what they are", async () => {
    const response = await trpcGet(
      new Request("http://localhost/api/trpc/settings.get"),
    );
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain("MERCADOPAGO_WEBHOOK_SECRET");
    expect(body).not.toContain("saved-");
    // The shared number is not listed at all.
    expect(body).not.toContain("WHATSAPP");
    expect(body).not.toContain("shared-");
  });

  it.each([
    ["a bad value", "MERCADOPAGO_ACCESS_TOKEN", "hush hush"],
    ["a long one", "MERCADOPAGO_ACCESS_TOKEN", `hush${"x".repeat(1000)}`],
    ["a number", "MERCADOPAGO_ACCESS_TOKEN", 918273645],
    ["an unknown key", "hushname", "hush"],
  ])("refuses %s without repeating it", async (_, name, value) => {
    const response = await trpcPost(
      new Request("http://localhost/api/trpc/keys.save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, value }),
      }),
    );
    const body = await response.text();
    expect(response.status).toBe(400);
    expect(body).not.toContain("hush");
    expect(body).not.toContain("918273645");
  });
});

import { describe, expect, it } from "vitest";
import { inbound, NOW } from "@/src/application/testFixtures";
import { fixedClock } from "@/src/adapters/memory/fakes";
import { createContainer } from "@/src/server/container";
import { readEnv } from "@/src/server/env";
import { inngestEndpoint, jobHandlers } from "@/src/server/jobs";

const env = { NODE_ENV: "development" };

describe("jobHandlers", () => {
  it("answers leftover messages after the daily outreach", async () => {
    const container = createContainer(readEnv(env), {
      clock: fixedClock(NOW),
    });
    await container.store.updateSettings({ paused: false });
    const [business] = await container.store.listBusinesses({
      state: "CONTACTED",
    });
    const message = await container.store.insertMessage({
      ...inbound(business.id, NOW),
      externalId: "left-over",
    });

    await jobHandlers(container).daily();

    expect((await container.store.getMessage(message!.id))?.status).toBe(
      "HANDLED",
    );
  });
});

describe("a delivery out of retries", () => {
  it("leaves the chat to the owner", async () => {
    const container = createContainer(readEnv(env), {
      clock: fixedClock(NOW),
    });
    const [order] = await container.store.listOrders({ status: "PAID" });

    await jobHandlers(container).deliveryFailed(order.id);

    const business = await container.store.getBusiness(order.businessId);
    expect(business?.handoff).toBe(true);
  });
});

describe("inngestEndpoint", () => {
  const request = () => new Request("http://localhost/api/inngest");

  it("is unavailable without the Inngest keys", async () => {
    const container = createContainer(readEnv(env));
    const response = await inngestEndpoint(container, request(), "GET");
    expect(response.status).toBe(503);
  });

  it("is served when configured, and refuses unsigned requests", async () => {
    const container = createContainer(
      readEnv({
        ...env,
        INNGEST_EVENT_KEY: "event",
        INNGEST_SIGNING_KEY: "signkey-test-00",
      }),
    );
    const response = await inngestEndpoint(container, request(), "GET");
    expect(response.status).toBe(401);
  });
});

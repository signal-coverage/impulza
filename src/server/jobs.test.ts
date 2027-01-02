import { describe, expect, it, vi } from "vitest";
import { inbound, NOW } from "@/src/application/testFixtures";
import { fixedClock } from "@/src/adapters/memory/fakes";
import { createContainer } from "@/src/server/container";
import { readEnv } from "@/src/server/env";
import { TransientAiError } from "@/src/ports/errors";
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

describe("a reply while the provider is busy", () => {
  const busy = async () => {
    const down = async (): Promise<never> => {
      throw new TransientAiError(new Error("high demand"));
    };
    const container = createContainer(readEnv(env), {
      clock: fixedClock(NOW),
      ai: { classify: down, reply: down },
    });
    const send = vi.fn(async () => {});
    container.alerts = { send };
    await container.store.updateSettings({ paused: false });
    const [business] = await container.store.listBusinesses({
      state: "CONTACTED",
    });
    const message = await container.store.insertMessage({
      ...inbound(business.id, NOW),
      externalId: "busy",
    });
    return { container, send, ids: [business.id, message!.id] as const };
  };

  it("is left for the queue to try again", async () => {
    const { container, send, ids } = await busy();
    await expect(jobHandlers(container).inboundMessage(...ids)).rejects.toThrow(
      TransientAiError,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("is reported at once without a queue", async () => {
    const { container, send, ids } = await busy();
    await container.jobs.inboundMessage(...ids);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "AI_ERROR" }),
    );
  });

  it("is reported when the queue gives up", async () => {
    const { container, send, ids } = await busy();
    await jobHandlers(container).replyFailed(...ids);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "AI_UNAVAILABLE" }),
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

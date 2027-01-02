import { describe, expect, it, vi } from "vitest";
import {
  createInngestClient,
  createInngestJobs,
} from "@/src/adapters/inngest/client";
import { createFunctions } from "@/src/adapters/inngest/functions";
import { TransientAiError } from "@/src/ports/errors";

const handlers = () => ({
  daily: vi.fn(async () => ({})),
  inboundMessage: vi.fn(async () => {}),
  replyFailed: vi.fn(async () => {}),
  deliverOrder: vi.fn(async () => {}),
  deliveryFailed: vi.fn(async () => {}),
});

const client = createInngestClient({ eventKey: "k", signingKey: "s" });

interface Built {
  opts: Record<string, unknown> & {
    onFailure?: (context: object) => Promise<unknown>;
  };
  fn: (context: object) => Promise<unknown>;
}

const step = { run: (_: string, run: () => unknown) => run() };

describe("inngest functions", () => {
  const run = handlers();
  const [daily, inbound, delivery] = createFunctions(
    client,
    run,
  ) as unknown as Built[];

  it("runs the daily job at 10:00 in Argentina", async () => {
    expect(daily.opts.triggers).toEqual([
      { cron: "TZ=America/Argentina/Buenos_Aires 0 10 * * *" },
    ]);
    await daily.fn({ step });
    expect(run.daily).toHaveBeenCalled();
  });

  it("answers one message at a time per business", async () => {
    expect(inbound.opts.concurrency).toEqual({
      limit: 1,
      key: "event.data.businessId",
    });
    await inbound.fn({
      event: { data: { businessId: "b1", messageId: "m1" } },
      step,
    });
    expect(run.inboundMessage).toHaveBeenCalledWith("b1", "m1");
  });

  const data = { businessId: "b1", messageId: "m1" };
  const answer = (attempt: number) =>
    inbound.fn({ event: { data }, step, attempt });

  it.each([
    [0, "60"],
    [1, "300"],
    [2, "900"],
    [3, "1800"],
  ])(
    "waits before trying a busy provider again (try %i)",
    async (attempt, seconds) => {
      run.inboundMessage.mockRejectedValueOnce(
        new TransientAiError(new Error("high demand")),
      );
      await expect(answer(attempt)).rejects.toMatchObject({
        name: "RetryAfterError",
        retryAfter: seconds,
      });
      expect(inbound.opts.retries).toBe(4);
    },
  );

  it("leaves any other failure as it is", async () => {
    const failure = new Error("database down");
    run.inboundMessage.mockRejectedValueOnce(failure);
    await expect(answer(0)).rejects.toBe(failure);
  });

  it("gives up on a reply once the retries are used up", async () => {
    await inbound.opts.onFailure!({
      event: { data: { event: { data } } },
      step,
    });
    expect(run.replyFailed).toHaveBeenCalledWith("b1", "m1");
  });

  it("delivers with retries, one at a time per order", async () => {
    expect(delivery.opts.concurrency).toEqual({
      limit: 1,
      key: "event.data.orderId",
    });
    expect(delivery.opts.retries).toBe(5);
    await delivery.fn({ event: { data: { orderId: "o1" } }, step });
    expect(run.deliverOrder).toHaveBeenCalledWith("o1");
  });

  it("gives up on a delivery once the retries are used up", async () => {
    // The failure event carries the one that started the delivery.
    await delivery.opts.onFailure!({
      event: { data: { event: { data: { orderId: "o1" } } } },
      step,
    });
    expect(run.deliveryFailed).toHaveBeenCalledWith("o1");
  });
});

describe("inngest jobs", () => {
  it("sends one event per job", async () => {
    const send = vi.fn(async () => ({ ids: [] }));
    const jobs = createInngestJobs({ send } as never);
    await jobs.inboundMessage("b1", "m1");
    await jobs.deliverOrder("o1");
    expect(send.mock.calls).toEqual([
      [
        {
          name: "chat/message.received",
          data: { businessId: "b1", messageId: "m1" },
        },
      ],
      [{ name: "order/paid", data: { orderId: "o1" } }],
    ]);
  });
});

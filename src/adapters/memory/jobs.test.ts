import { describe, expect, it } from "vitest";
import { createInlineJobs } from "@/src/adapters/memory/jobs";

const gate = () => {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open, opened };
};

describe("inline jobs", () => {
  it("runs a handler before resolving", async () => {
    const seen: string[] = [];
    const jobs = createInlineJobs({
      inboundMessage: async (b, m) => {
        seen.push(`${b}/${m}`);
      },
      deliverOrder: async (o) => {
        seen.push(o);
      },
    });
    await jobs.inboundMessage("b1", "m1");
    await jobs.deliverOrder("o1");
    expect(seen).toEqual(["b1/m1", "o1"]);
  });

  it("runs one job at a time per business", async () => {
    const first = gate();
    const seen: string[] = [];
    const jobs = createInlineJobs({
      inboundMessage: async (b, m) => {
        if (m === "m1") await first.opened;
        seen.push(`${b}/${m}`);
      },
      deliverOrder: async () => {},
    });
    const slow = jobs.inboundMessage("b1", "m1");
    const queued = jobs.inboundMessage("b1", "m2");
    await jobs.inboundMessage("b2", "m3");
    expect(seen).toEqual(["b2/m3"]);
    first.open();
    await Promise.all([slow, queued]);
    expect(seen).toEqual(["b2/m3", "b1/m1", "b1/m2"]);
  });

  it("reports a failure without blocking the next job", async () => {
    let calls = 0;
    const jobs = createInlineJobs({
      inboundMessage: async () => {
        if (calls++ === 0) throw new Error("boom");
      },
      deliverOrder: async () => {},
    });
    await expect(jobs.inboundMessage("b1", "m1")).rejects.toThrow("boom");
    await jobs.inboundMessage("b1", "m2");
    expect(calls).toBe(2);
  });
});

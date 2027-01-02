import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/src/adapters/memory/store";
import { describeStoreContract } from "@/src/adapters/memory/storeContract";

describeStoreContract("memory", () => createMemoryStore());

describe("createMemoryStore with initial data", () => {
  it("serves the given records and settings", async () => {
    const store = createMemoryStore({
      targets: [
        {
          id: "t1",
          category: "bakery",
          zone: "Palermo",
          active: true,
          lastRunAt: null,
          zonePlaceId: null,
          radiusKm: null,
        },
      ],
      settings: { dailyCap: 3 },
    });
    expect(await store.listTargets()).toHaveLength(1);
    expect(await store.getSettings()).toMatchObject({
      paused: true,
      dailyCap: 3,
    });
  });
});

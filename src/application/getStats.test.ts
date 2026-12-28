import { describe, expect, it } from "vitest";
import { listPages } from "@/src/application/businessViews";
import { getStats } from "@/src/application/getStats";
import { createPlaceDirectory } from "@/src/application/placeDirectory";
import { business, outreach } from "@/src/application/testFixtures";
import { createFakePlaces } from "@/src/adapters/memory/fakes";
import type { Order } from "@/src/domain/types";
import { NO_FILTERS } from "@/src/domain/pipeline";

const paid = { id: "o1", businessId: "b1", status: "PAID" } as Order;

async function waitingFor(state: "DELIVERED" | "OPTED_OUT", orders: Order[]) {
  const deps = outreach({
    businesses: [business("b1", { state, handoff: true })],
    orders,
  });
  const directory = createPlaceDirectory(createFakePlaces(), deps.clock);
  const { pages } = await listPages(
    { ...deps, directory },
    {
      filters: NO_FILTERS,
      sort: "newest",
      withAddress: false,
      pages: [{ show: "waiting", limit: 10 }],
    },
  );
  return {
    count: (await getStats(deps)).waiting,
    listed: pages[0].total === 1,
  };
}

describe("the sales figures", () => {
  const at = new Date("2026-12-27T12:00:00Z");
  const sale = (businessId: string, reversedArs?: number) => ({
    ...paid,
    id: `o-${businessId}`,
    businessId,
    amountArs: 1000,
    createdAt: at,
    ...(reversedArs !== undefined && {
      reversal: {
        kind:
          reversedArs === 1000
            ? ("REFUNDED" as const)
            : ("PARTIAL_REFUND" as const),
        amountArs: reversedArs,
        at,
      },
    }),
  });
  const won = (id: string) =>
    business(id, { state: "DELIVERED", handoff: true, contactedAt: at });

  it("takes refunds out of the money, the success rate and the funnel", async () => {
    const deps = outreach({
      businesses: [won("b1"), won("b2"), won("b3")],
      orders: [sale("b1"), sale("b2", 1000), sale("b3", 400)],
    });
    const stats = await getStats(deps);
    expect(stats.receivedArs).toBe(1600);
    expect(stats.reversedArs).toBe(1400);
    expect(stats.funnel.steps.map((step) => step.count)).toEqual([3, 3, 3, 2]);
    expect(stats.funnel.reversed).toBe(1);
    expect(stats.successRate).toBeCloseTo(2 / 3);
    // Refunded before delivery: no site is owed, the chat still waits.
    expect(stats.waiting).toBe(3);
  });
});

describe("handoffs the owner must see", () => {
  it("counts a delivered client that needs a person", async () => {
    expect(await waitingFor("DELIVERED", [])).toEqual({
      count: 1,
      listed: true,
    });
  });

  it("counts an opted-out client whose paid site was not delivered", async () => {
    expect(await waitingFor("OPTED_OUT", [paid])).toEqual({
      count: 1,
      listed: true,
    });
  });

  it("still leaves out an opted-out chat with nothing owed", async () => {
    expect(await waitingFor("OPTED_OUT", [])).toEqual({
      count: 0,
      listed: false,
    });
  });
});

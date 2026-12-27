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

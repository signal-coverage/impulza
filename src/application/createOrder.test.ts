import { describe, expect, it, vi } from "vitest";
import { createFakePayments } from "@/src/adapters/memory/payments";
import { createOrder, NoPriceError } from "@/src/application/createOrder";
import { business, outreach } from "@/src/application/testFixtures";
import type { MemoryData } from "@/src/adapters/memory/store";

const prices = { priceLandingArs: 150_000, priceRedesignArs: 220_000 };

function setup(data: MemoryData = {}) {
  const payments = createFakePayments();
  const createPreference = vi.spyOn(payments, "createPreference");
  const deps = {
    ...outreach({
      businesses: [business("b1", { state: "PREVIEW_SENT" })],
      settings: prices,
      ...data,
    }),
    payments,
  };
  return { deps, createPreference };
}

describe("createOrder", () => {
  it("creates a pending order priced by the offer", async () => {
    const { deps, createPreference } = setup({
      businesses: [business("b1", { offer: "REDESIGN" })],
    });
    const order = await createOrder(deps, "b1");
    expect(order).toMatchObject({
      businessId: "b1",
      amountArs: 220_000,
      status: "PENDING",
      preferenceId: `fake-pref-${order.id}`,
      paymentUrl: `https://example.com/demo-checkout/${order.id}`,
      paymentId: null,
    });
    expect(order.downloadToken).toHaveLength(43);
    expect(createPreference).toHaveBeenCalledWith({
      id: order.id,
      amountArs: 220_000,
      title: "Sitio web - Que te vean",
    });
  });

  it("reuses the pending order and its link", async () => {
    const { deps, createPreference } = setup();
    const first = await createOrder(deps, "b1");
    await deps.store.updateSettings({ priceLandingArs: 999 });
    expect(await createOrder(deps, "b1")).toEqual(first);
    expect(createPreference).toHaveBeenCalledTimes(1);
    expect(await deps.store.listOrders()).toHaveLength(1);
  });

  it("asks for the link again when it failed before", async () => {
    const { deps, createPreference } = setup();
    createPreference.mockRejectedValueOnce(new Error("down"));
    await expect(createOrder(deps, "b1")).rejects.toThrow("down");
    const order = await createOrder(deps, "b1");
    expect(order.paymentUrl).not.toBeNull();
    expect(await deps.store.listOrders()).toHaveLength(1);
  });

  it("refuses to invent a price", async () => {
    const { deps } = setup({ settings: { priceLandingArs: null } });
    await expect(createOrder(deps, "b1")).rejects.toThrow(NoPriceError);
    expect(await deps.store.listOrders()).toEqual([]);
  });

  it("rejects an unknown business", async () => {
    await expect(createOrder(setup().deps, "nope")).rejects.toThrow();
  });
});

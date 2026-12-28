import { describe, expect, it, vi } from "vitest";
import { createFakePayments } from "@/src/adapters/memory/payments";
import { createOrder, NoPriceError } from "@/src/application/createOrder";
import { business, outreach } from "@/src/application/testFixtures";
import type { MemoryData } from "@/src/adapters/memory/store";

const prices = { priceLandingArs: 150_000, priceRedesignArs: 220_000 };

function setup(data: MemoryData = {}) {
  const payments = createFakePayments();
  const createCheckout = vi.spyOn(payments, "createCheckout");
  const deps = {
    ...outreach({
      businesses: [business("b1", { state: "PREVIEW_SENT" })],
      settings: prices,
      ...data,
    }),
    payments,
  };
  return { deps, payments, createCheckout };
}

describe("createOrder", () => {
  it("creates a pending order priced by the offer", async () => {
    const { deps, createCheckout } = setup({
      businesses: [business("b1", { offer: "REDESIGN" })],
    });
    const order = await createOrder(deps, "b1");
    expect(order).toMatchObject({
      businessId: "b1",
      amountArs: 220_000,
      status: "PENDING",
      preferenceId: `fake-checkout-${order.id}`,
      paymentUrl: `https://example.com/demo-checkout/${order.id}`,
      paymentId: null,
    });
    expect(order.downloadToken).toHaveLength(43);
    expect(createCheckout).toHaveBeenCalledWith({
      id: order.id,
      amountArs: 220_000,
      title: "Sitio web - Impulza",
      replaces: null,
    });
  });

  it("passes on the email the client gave", async () => {
    const { deps, createCheckout } = setup({
      businesses: [business("b1", { payerEmail: "ana@correo.com" })],
    });
    await createOrder(deps, "b1");
    expect(createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ payerEmail: "ana@correo.com" }),
    );
  });

  it("reuses the pending order and its link", async () => {
    const { deps, createCheckout } = setup();
    const first = await createOrder(deps, "b1");
    await deps.store.updateSettings({ priceLandingArs: 999 });
    expect(await createOrder(deps, "b1")).toEqual(first);
    expect(createCheckout).toHaveBeenCalledTimes(1);
    expect(await deps.store.listOrders()).toHaveLength(1);
  });

  const closed = {
    status: "CLOSED" as const,
    amount: 150_000,
    paidAmount: 0,
    currency: "ARS",
    orderId: "o",
  };

  it.each([
    ["was rejected or expired", closed],
    ["no longer exists", null],
  ])("replaces a link whose checkout %s", async (_, found) => {
    const { deps, payments, createCheckout } = setup();
    const first = await createOrder(deps, "b1");
    await deps.store.updateSettings({ priceLandingArs: 999 });
    vi.spyOn(payments, "getCheckout").mockResolvedValueOnce(found);
    const second = await createOrder(deps, "b1");
    expect(second.id).toBe(first.id);
    expect(second.preferenceId).not.toBe(first.preferenceId);
    expect(createCheckout).toHaveBeenLastCalledWith({
      id: first.id,
      amountArs: 150_000,
      title: "Sitio web - Impulza",
      replaces: first.preferenceId,
    });
    expect(await deps.store.listOrders()).toHaveLength(1);
  });

  it("keeps the link of a checkout that is already paid", async () => {
    const { deps, payments, createCheckout } = setup();
    const first = await createOrder(deps, "b1");
    vi.spyOn(payments, "getCheckout").mockResolvedValueOnce({
      ...closed,
      status: "PAID",
    });
    expect(await createOrder(deps, "b1")).toEqual(first);
    expect(createCheckout).toHaveBeenCalledTimes(1);
  });

  it("makes no second link while it cannot tell whether the first works", async () => {
    const { deps, payments, createCheckout } = setup();
    await createOrder(deps, "b1");
    vi.spyOn(payments, "getCheckout").mockRejectedValueOnce(new Error("down"));
    await expect(createOrder(deps, "b1")).rejects.toThrow("down");
    expect(createCheckout).toHaveBeenCalledTimes(1);
  });

  it("asks for the link again when it failed before", async () => {
    const { deps, createCheckout } = setup();
    createCheckout.mockRejectedValueOnce(new Error("down"));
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

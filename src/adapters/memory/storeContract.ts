import { beforeEach, describe, expect, it } from "vitest";
import type { ReversalKind } from "@/src/domain/types";
import type { Store } from "@/src/ports/store";

const at = (iso: string) => new Date(iso);

const business = (placeId: string) => ({
  placeId,
  state: "NEW" as const,
  offer: "LANDING" as const,
  category: "bakery",
  zone: "Palermo",
  phone: "+5491123456789",
  siteData: null,
  handoff: false,
  contactedAt: null,
  createdAt: at("2026-12-27T12:00:00Z"),
});

const message = (businessId: string, externalId: string | null) => ({
  businessId,
  direction: "OUT" as const,
  author: "SYSTEM" as const,
  kind: "TEMPLATE" as const,
  body: "hola",
  externalId,
  status: "SENDING" as const,
  createdAt: at("2026-12-27T12:00:00Z"),
});

const order = (businessId: string, downloadToken: string) => ({
  businessId,
  amountArs: 1000,
  status: "PENDING" as const,
  preferenceId: null,
  paymentId: null,
  paymentUrl: null,
  downloadToken,
  createdAt: at("2026-12-27T12:00:00Z"),
});

/** Behavior every Store implementation must share. */
export function describeStoreContract(
  name: string,
  makeStore: () => Store | Promise<Store>,
): void {
  describe(`${name}: Store contract`, () => {
    let store: Store;
    beforeEach(async () => {
      store = await makeStore();
    });

    describe("businesses", () => {
      it("inserts and reads back a business", async () => {
        const saved = await store.insertBusiness(business("p1"));
        expect(saved?.id).toBeTruthy();
        expect(await store.getBusiness(saved!.id)).toEqual(saved);
        expect(await store.findBusinessByPlaceId("p1")).toEqual(saved);
        expect(await store.findBusinessByPhone("+5491123456789")).toEqual(
          saved,
        );
      });

      it("returns null for a duplicate placeId", async () => {
        await store.insertBusiness(business("p1"));
        expect(await store.insertBusiness(business("p1"))).toBeNull();
        expect(await store.listBusinesses()).toHaveLength(1);
      });

      it("returns null for unknown records", async () => {
        expect(await store.getBusiness("missing")).toBeNull();
        expect(await store.findBusinessByPlaceId("missing")).toBeNull();
        expect(await store.findBusinessByPhone("+540000")).toBeNull();
      });

      it("updates a business", async () => {
        const saved = await store.insertBusiness(business("p1"));
        const contactedAt = at("2026-12-28T12:00:00Z");
        await store.updateBusiness(saved!.id, {
          state: "CONTACTED",
          contactedAt,
          siteData: { name: "La Espiga" },
        });
        expect(await store.getBusiness(saved!.id)).toMatchObject({
          placeId: "p1",
          state: "CONTACTED",
          contactedAt,
          siteData: { name: "La Espiga" },
        });
      });

      it("rejects updating an unknown business", async () => {
        await expect(
          store.updateBusiness("missing", { handoff: true }),
        ).rejects.toThrow();
      });

      it("filters by state", async () => {
        const first = await store.insertBusiness(business("p1"));
        await store.insertBusiness(business("p2"));
        await store.updateBusiness(first!.id, { state: "LOST" });
        const lost = await store.listBusinesses({ state: "LOST" });
        expect(lost.map((b) => b.placeId)).toEqual(["p1"]);
      });

      it("keeps the payer email and the design, and clears them with null", async () => {
        const saved = await store.insertBusiness(business("p1"));
        expect(saved).not.toHaveProperty("payerEmail");
        expect(saved).not.toHaveProperty("design");

        await store.updateBusiness(saved!.id, {
          payerEmail: "ana@example.com",
          design: "EDITORIAL",
        });
        // Other patches leave them alone.
        await store.updateBusiness(saved!.id, { handoff: true });
        expect(await store.getBusiness(saved!.id)).toMatchObject({
          payerEmail: "ana@example.com",
          design: "EDITORIAL",
        });

        await store.updateBusiness(saved!.id, {
          payerEmail: null,
          design: null,
        });
        const cleared = await store.getBusiness(saved!.id);
        expect(cleared).not.toHaveProperty("payerEmail");
        expect(cleared).not.toHaveProperty("design");
      });

      it("does not let callers mutate stored records", async () => {
        const saved = await store.insertBusiness(business("p1"));
        saved!.state = "LOST";
        (await store.getBusiness(saved!.id))!.handoff = true;
        expect(await store.getBusiness(saved!.id)).toMatchObject({
          state: "NEW",
          handoff: false,
        });
      });
    });

    describe("audits", () => {
      it("returns the latest audit", async () => {
        expect(await store.getAudit("b1")).toBeNull();
        const audit = {
          businessId: "b1",
          score: 30,
          findings: ["lento"],
          createdAt: at("2026-12-27T12:00:00Z"),
        };
        await store.saveAudit(audit);
        await store.saveAudit({
          ...audit,
          score: 80,
          createdAt: at("2026-12-28T12:00:00Z"),
        });
        expect((await store.getAudit("b1"))?.score).toBe(80);
      });
    });

    describe("messages", () => {
      it("returns null for a duplicate externalId", async () => {
        expect(
          await store.insertMessage(message("b1", "wamid.1")),
        ).toBeTruthy();
        expect(await store.insertMessage(message("b2", "wamid.1"))).toBeNull();
        expect(await store.listMessages()).toHaveLength(1);
      });

      it("frees an externalId once it is cleared", async () => {
        const claimed = await store.insertMessage(message("b1", "claim:b1"));
        await store.updateMessage(claimed!.id, { externalId: null });
        expect(await store.findMessageByExternalId("claim:b1")).toBeNull();
        expect(
          await store.insertMessage(message("b1", "claim:b1")),
        ).toBeTruthy();
      });

      it("keeps the media id of an image", async () => {
        const saved = await store.insertMessage({
          ...message("b1", null),
          kind: "IMAGE",
          mediaId: "media-1",
        });
        expect((await store.getMessage(saved!.id))?.mediaId).toBe("media-1");
      });

      it("keeps what a template was for and where it went", async () => {
        const plain = await store.insertMessage(message("b1", null));
        const followUp = await store.insertMessage({
          ...message("b1", null),
          purpose: "FOLLOW_UP",
          test: true,
        });
        const read = await store.getMessage(plain!.id);
        expect(read).not.toHaveProperty("purpose");
        expect(read).not.toHaveProperty("test");
        expect(await store.getMessage(followUp!.id)).toMatchObject({
          purpose: "FOLLOW_UP",
          test: true,
        });
      });

      it("accepts several messages without externalId", async () => {
        await store.insertMessage(message("b1", null));
        expect(await store.insertMessage(message("b1", null))).toBeTruthy();
      });

      it("updates status and externalId, then finds by externalId", async () => {
        const saved = await store.insertMessage(message("b1", null));
        await store.updateMessage(saved!.id, {
          status: "SENT",
          externalId: "wamid.9",
        });
        expect(await store.findMessageByExternalId("wamid.9")).toMatchObject({
          id: saved!.id,
          status: "SENT",
        });
        expect(await store.getMessage(saved!.id)).toMatchObject({
          externalId: "wamid.9",
        });
        expect(await store.findMessageByExternalId("nope")).toBeNull();
      });

      // The sales agent answers "the newest message": ties must not reorder.
      it("keeps insertion order for equal creation times", async () => {
        const bodies = ["a", "b", "c", "d"];
        for (const body of bodies) {
          await store.insertMessage({ ...message("b1", null), body });
        }
        const listed = await store.listMessages({ businessId: "b1" });
        expect(listed.map((m) => m.body)).toEqual(bodies);
      });

      it("filters and orders by creation time", async () => {
        await store.insertMessage({
          ...message("b1", null),
          body: "second",
          createdAt: at("2026-12-28T00:00:00Z"),
        });
        await store.insertMessage({
          ...message("b1", null),
          body: "first",
          direction: "IN",
          kind: "TEXT",
          createdAt: at("2026-12-26T00:00:00Z"),
        });
        await store.insertMessage(message("b2", null));

        const own = await store.listMessages({ businessId: "b1" });
        expect(own.map((m) => m.body)).toEqual(["first", "second"]);
        expect(
          await store.listMessages({ direction: "IN", kind: "TEXT" }),
        ).toHaveLength(1);
        const recent = await store.listMessages({
          since: at("2026-12-27T12:00:00Z"),
          kind: "TEMPLATE",
        });
        expect(recent).toHaveLength(2);
      });
    });

    describe("previews", () => {
      it("stores previews by token and business", async () => {
        const preview = {
          token: "t1",
          businessId: "b1",
          data: {
            name: "La Espiga",
            tagline: "",
            description: "",
            services: ["pan"],
            hours: "",
            address: "",
            whatsapp: "",
            photos: [],
            category: "bakery",
          },
          createdAt: at("2026-12-27T12:00:00Z"),
          expiresAt: at("2027-01-11T12:00:00Z"),
        };
        await store.insertPreview(preview);
        expect(await store.getPreview("t1")).toEqual(preview);
        expect(await store.getPreview("t2")).toBeNull();
        expect(await store.listPreviews("b1")).toEqual([preview]);
      });
    });

    describe("orders", () => {
      it("inserts, updates and finds orders", async () => {
        const saved = await store.insertOrder(order("b1", "d1"));
        await store.updateOrder(saved.id, { preferenceId: "pref" });
        expect(await store.getOrder(saved.id)).toMatchObject({
          preferenceId: "pref",
        });
        expect((await store.findOrderByDownloadToken("d1"))?.id).toBe(saved.id);
        expect(await store.listOrders({ businessId: "b1" })).toHaveLength(1);
        expect(await store.listOrders({ status: "PAID" })).toHaveLength(0);
      });

      it("marks a pending order as paid only once", async () => {
        const saved = await store.insertOrder(order("b1", "d1"));
        const paid = await store.markOrderPaid(saved.id, "pay-1");
        expect(paid).toMatchObject({ status: "PAID", paymentId: "pay-1" });
        expect(await store.markOrderPaid(saved.id, "pay-1")).toBeNull();
        expect((await store.findOrderByPaymentId("pay-1"))?.id).toBe(saved.id);
      });

      it("does not apply one payment to two orders", async () => {
        const first = await store.insertOrder(order("b1", "d1"));
        const second = await store.insertOrder(order("b2", "d2"));
        await store.markOrderPaid(first.id, "pay-1");
        expect(await store.markOrderPaid(second.id, "pay-1")).toBeNull();
      });
    });

    describe("reversals", () => {
      const reversal = (kind: ReversalKind, amountArs: number) => ({
        kind,
        amountArs,
        at: at("2026-12-29T12:00:00Z"),
      });

      async function paidOrder() {
        const saved = await store.insertOrder(order("b1", "d1"));
        await store.markOrderPaid(saved.id, "pay-1");
        return saved.id;
      }

      it("records a reversal without touching the fulfilment status", async () => {
        const id = await paidOrder();
        expect(await store.getOrder(id)).not.toHaveProperty("reversal");

        const recorded = await store.recordReversal(
          id,
          reversal("PARTIAL_REFUND", 300),
        );
        expect(recorded).toMatchObject({
          status: "PAID",
          paymentId: "pay-1",
          reversal: reversal("PARTIAL_REFUND", 300),
        });
        expect((await store.getOrder(id))?.reversal).toEqual(
          reversal("PARTIAL_REFUND", 300),
        );
        expect((await store.listOrders())[0].reversal?.amountArs).toBe(300);
      });

      it("only moves forward: repeats and older news change nothing", async () => {
        const id = await paidOrder();
        const record = (kind: ReversalKind, amountArs: number) =>
          store.recordReversal(id, reversal(kind, amountArs));

        expect(await record("PARTIAL_REFUND", 300)).not.toBeNull();
        expect(await record("PARTIAL_REFUND", 300)).toBeNull();
        expect(await record("PARTIAL_REFUND", 200)).toBeNull();
        expect(await record("PARTIAL_REFUND", 500)).not.toBeNull();
        expect(await record("REFUNDED", 1000)).not.toBeNull();
        expect(await record("PARTIAL_REFUND", 1000)).toBeNull();
        expect(await record("CHARGED_BACK", 1000)).not.toBeNull();
        expect(await record("REFUNDED", 1000)).toBeNull();
        expect((await store.getOrder(id))?.reversal?.kind).toBe("CHARGED_BACK");
      });

      it("survives the order being marked delivered", async () => {
        const id = await paidOrder();
        await store.recordReversal(id, reversal("REFUNDED", 1000));
        await store.updateOrder(id, { status: "DELIVERED" });
        expect(await store.getOrder(id)).toMatchObject({
          status: "DELIVERED",
          reversal: { kind: "REFUNDED" },
        });
        expect(await store.markOrderPaid(id, "pay-2")).toBeNull();
      });

      it("returns null for an unknown order", async () => {
        expect(
          await store.recordReversal("missing", reversal("REFUNDED", 1000)),
        ).toBeNull();
      });
    });

    describe("opt-outs", () => {
      it("remembers a number, once or twice", async () => {
        const when = at("2026-12-27T12:00:00Z");
        expect(await store.isOptedOut("+5491100000000")).toBe(false);
        await store.addOptOut({ phone: "+5491100000000", createdAt: when });
        await store.addOptOut({ phone: "+5491100000000", createdAt: when });
        expect(await store.isOptedOut("+5491100000000")).toBe(true);
      });
    });

    describe("search targets", () => {
      it("adds, updates, lists and removes targets", async () => {
        const target = await store.insertTarget({
          category: "bakery",
          zone: "Palermo",
        });
        expect(target).toMatchObject({ active: true, lastRunAt: null });
        await store.updateTarget(target.id, { active: false });
        expect((await store.getTarget(target.id))?.active).toBe(false);
        expect(await store.listTargets()).toHaveLength(1);
        await store.removeTarget(target.id);
        expect(await store.listTargets()).toHaveLength(0);
      });

      it("keeps the location and radius a target was given", async () => {
        const plain = await store.insertTarget({
          category: "bakery",
          zone: "Palermo",
        });
        expect(plain).toMatchObject({ zonePlaceId: null, radiusKm: null });
        const located = await store.insertTarget({
          category: "bakery",
          zone: "Palermo",
          zonePlaceId: "zone-1",
          radiusKm: 5,
        });
        await store.updateTarget(located.id, { active: false });
        expect(await store.getTarget(located.id)).toMatchObject({
          zonePlaceId: "zone-1",
          radiusKm: 5,
        });
      });
    });

    describe("deletion", () => {
      /** A business with one of everything, and a second one left alone. */
      async function twoBusinesses() {
        const made = [];
        for (const [placeId, token] of [
          ["p1", "d1"],
          ["p2", "d2"],
        ]) {
          const { id } = (await store.insertBusiness({
            ...business(placeId),
            siteData: { name: "La Espiga" },
            handoff: true,
            contactedAt: at("2026-12-27T13:00:00Z"),
          }))!;
          await store.updateBusiness(id, {
            payerEmail: "ana@example.com",
            design: "BOLD",
          });
          await store.saveAudit({
            businessId: id,
            score: 30,
            findings: ["lento"],
            createdAt: at("2026-12-27T12:00:00Z"),
          });
          await store.insertMessage(message(id, `wamid.${placeId}`));
          await store.insertPreview({
            token: `t-${placeId}`,
            businessId: id,
            data: {} as never,
            createdAt: at("2026-12-27T12:00:00Z"),
            expiresAt: at("2027-01-11T12:00:00Z"),
          });
          const paid = await store.insertOrder(order(id, token));
          await store.updateOrder(paid.id, {
            preferenceId: `checkout-${placeId}`,
            paymentUrl: "https://pay.example.com/1",
          });
          await store.markOrderPaid(paid.id, `pay-${placeId}`);
          // A link was issued, so it can still be paid.
          const linked = await store.insertOrder(order(id, `${token}-linked`));
          await store.updateOrder(linked.id, {
            preferenceId: `open-${placeId}`,
            paymentUrl: "https://pay.example.com/2",
          });
          await store.insertOrder(order(id, `${token}-unused`));
          made.push(id);
        }
        return made;
      }

      it("erases a business's data and keeps what a payment needs", async () => {
        const [gone, kept] = await twoBusinesses();
        await store.eraseBusinessData(gone);
        await store.eraseBusinessData(gone);

        expect(await store.listMessages({ businessId: gone })).toEqual([]);
        expect(await store.findMessageByExternalId("wamid.p1")).toBeNull();
        expect(await store.getAudit(gone)).toBeNull();
        expect(await store.listPreviews(gone)).toEqual([]);
        expect(await store.getPreview("t-p1")).toBeNull();
        expect(await store.getBusiness(gone)).not.toHaveProperty("payerEmail");
        expect((await store.getBusiness(kept))?.payerEmail).toBe(
          "ana@example.com",
        );

        const orders = await store.listOrders({ businessId: gone });
        expect(orders).toMatchObject([
          { status: "PAID", paymentId: "pay-p1", paymentUrl: null },
          { status: "PENDING", preferenceId: "open-p1", paymentUrl: null },
        ]);
        expect(orders).toHaveLength(2);

        // The other business keeps everything.
        expect(await store.listMessages({ businessId: kept })).toHaveLength(1);
        expect(await store.getAudit(kept)).not.toBeNull();
        expect(await store.getPreview("t-p2")).not.toBeNull();
        expect(await store.listOrders({ businessId: kept })).toHaveLength(3);
        expect(
          (await store.listOrders({ businessId: kept }))[0].paymentUrl,
        ).toBeTruthy();
      });

      it("removes a business from every lookup and list", async () => {
        const [gone, kept] = await twoBusinesses();
        await store.removeBusiness(gone);
        await store.removeBusiness(gone);

        expect(await store.getBusiness(gone)).toBeNull();
        expect(await store.findBusinessByPlaceId("p1")).toBeNull();
        expect((await store.listBusinesses()).map((b) => b.id)).toEqual([kept]);
        expect(await store.listBusinesses({ state: "NEW" })).toHaveLength(1);
        // The phone is forgotten: only the other business still has it.
        expect((await store.findBusinessByPhone("+5491123456789"))?.id).toBe(
          kept,
        );
        await expect(
          store.updateBusiness(gone, { siteData: { name: "La Espiga" } }),
        ).rejects.toThrow();
        await expect(store.updateBusiness(gone, {})).rejects.toThrow();
      });

      // Their placeId is made of their number, which has to be forgotten.
      it("keeps nothing of the number of a removed client who wrote first", async () => {
        const input = business("whatsapp:+5491155550000");
        const gone = (await store.insertBusiness(input))!;
        await store.removeBusiness(gone.id);
        expect(await store.insertBusiness(input)).not.toBeNull();
      });

      it("keeps what a client who wrote first says about the business", async () => {
        const [id] = await twoBusinesses();
        await store.updateBusiness(id, { category: "gym", zone: "Lanús" });
        expect(await store.getBusiness(id)).toMatchObject({
          category: "gym",
          zone: "Lanús",
        });
      });

      // Otherwise the next search would find it and contact it again.
      it("keeps the placeId of a removed business taken", async () => {
        const [gone] = await twoBusinesses();
        await store.removeBusiness(gone);
        expect(await store.insertBusiness(business("p1"))).toBeNull();
      });
    });

    describe("settings", () => {
      it("starts paused with a cap of 10 and no prices", async () => {
        expect(await store.getSettings()).toEqual({
          paused: true,
          dailyCap: 10,
          testRecipient: null,
          priceLandingArs: null,
          priceRedesignArs: null,
          followUpEnabled: false,
          templates: {},
          aiProvider: "anthropic",
          quoteMessage: null,
          replyStyle: "balanced",
        });
      });

      it("keeps the quote message and the reply style", async () => {
        await store.updateSettings({
          quoteMessage: "Lo vemos aparte.",
          replyStyle: "chatty",
        });
        await store.updateSettings({ dailyCap: 7 });
        expect(await store.getSettings()).toMatchObject({
          quoteMessage: "Lo vemos aparte.",
          replyStyle: "chatty",
        });
        await store.updateSettings({ quoteMessage: null });
        expect((await store.getSettings()).quoteMessage).toBeNull();
      });

      it("keeps the AI provider through later changes", async () => {
        await store.updateSettings({ aiProvider: "google" });
        await store.updateSettings({ dailyCap: 5 });
        expect(await store.getSettings()).toMatchObject({
          aiProvider: "google",
        });
      });

      it("keeps the chosen templates and the follow-up switch", async () => {
        const templates = {
          FIRST: { name: "hola", language: "es_AR", text: "¡Hola, {{1}}!" },
          RESUME: { name: "volver", language: "en", text: "Hi {{1}}" },
        };
        await store.updateSettings({ followUpEnabled: true, templates });
        await store.updateSettings({ dailyCap: 5 });
        expect(await store.getSettings()).toMatchObject({
          followUpEnabled: true,
          templates,
        });
        await store.updateSettings({ followUpEnabled: false, templates: {} });
        expect(await store.getSettings()).toMatchObject({
          followUpEnabled: false,
          templates: {},
        });
      });

      it("merges updates", async () => {
        await store.updateSettings({ paused: false });
        await store.updateSettings({ dailyCap: 5 });
        expect(await store.getSettings()).toMatchObject({
          paused: false,
          dailyCap: 5,
        });
      });
    });
  });
}

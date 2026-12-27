import { describe, expect, it } from "vitest";
import { createFakeAuditor, fixedClock } from "@/src/adapters/memory/fakes";
import { createMemoryStore } from "@/src/adapters/memory/store";
import { auditSite } from "@/src/application/auditSite";

const now = new Date("2026-12-27T13:00:00Z");

async function setup(findings: string[]) {
  const store = createMemoryStore();
  const business = (await store.insertBusiness({
    placeId: "p1",
    state: "NEW",
    offer: "REDESIGN",
    category: "bakery",
    zone: "Palermo",
    phone: "+5491123456789",
    siteData: null,
    handoff: false,
    contactedAt: null,
    createdAt: now,
  }))!;
  const auditor = createFakeAuditor(() => ({ score: 42, findings }));
  return { store, business, deps: { store, auditor, clock: fixedClock(now) } };
}

describe("auditSite", () => {
  it("stores the audit with at most three findings", async () => {
    const { store, business, deps } = await setup(["a", "b", "c", "d"]);
    const audit = await auditSite(deps, business, "https://x.com.ar");
    expect(audit).toEqual({
      businessId: business.id,
      score: 42,
      findings: ["a", "b", "c"],
      createdAt: now,
    });
    expect(await store.getAudit(business.id)).toEqual(audit);
    expect((await store.getBusiness(business.id))?.state).toBe("NEW");
  });

  it("marks a redesign candidate without findings as lost", async () => {
    const { store, business, deps } = await setup([]);
    await auditSite(deps, business, "https://x.com.ar");
    expect((await store.getBusiness(business.id))?.state).toBe("LOST");
  });

  it("stores nothing when the audit fails", async () => {
    const { store, business, deps } = await setup([]);
    const auditor = createFakeAuditor(() => {
      throw new Error("unreachable site");
    });
    await expect(
      auditSite({ ...deps, auditor }, business, "https://x.com.ar"),
    ).rejects.toThrow("unreachable site");
    expect(await store.getAudit(business.id)).toBeNull();
    expect((await store.getBusiness(business.id))?.state).toBe("NEW");
  });
});

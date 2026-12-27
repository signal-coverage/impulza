import { canTransition } from "@/src/domain/state";
import type { Audit, Business } from "@/src/domain/types";
import type { SiteAuditor } from "@/src/ports/auditor";
import type { Clock } from "@/src/ports/clock";
import type { Store } from "@/src/ports/store";

const MAX_FINDINGS = 3;

export async function auditSite(
  deps: { store: Store; auditor: SiteAuditor; clock: Clock },
  business: Business,
  website: string,
): Promise<Audit> {
  const { store, auditor, clock } = deps;
  const { score, findings } = await auditor.audit(website);
  const audit: Audit = {
    businessId: business.id,
    score,
    findings: findings.slice(0, MAX_FINDINGS),
    createdAt: clock.now(),
  };
  await store.saveAudit(audit);

  // With nothing concrete to improve there is no honest redesign offer.
  if (
    business.offer === "REDESIGN" &&
    audit.findings.length === 0 &&
    canTransition(business.state, "LOST")
  ) {
    await store.updateBusiness(business.id, { state: "LOST" });
  }
  return audit;
}

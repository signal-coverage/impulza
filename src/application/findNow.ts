import { auditSite } from "@/src/application/auditSite";
import { findCandidates } from "@/src/application/findCandidates";
import type { PlaceDirectory } from "@/src/application/placeDirectory";
import { nextTargets } from "@/src/domain/targets";
import type { SiteAuditor } from "@/src/ports/auditor";
import type { Clock } from "@/src/ports/clock";
import type { PlacesClient } from "@/src/ports/places";
import type { Store } from "@/src/ports/store";

interface Deps {
  store: Store;
  places: PlacesClient;
  auditor: SiteAuditor;
  clock: Clock;
  directory: PlaceDirectory;
}

/** Finds and audits candidates without messaging anyone. */
export async function findNow(deps: Deps, targetId?: string) {
  const target = targetId
    ? await deps.store.getTarget(targetId)
    : nextTargets(await deps.store.listTargets())[0];
  if (!target) return null;

  const candidates = await findCandidates(deps, target);
  const audits = await Promise.allSettled(
    candidates.map(({ business, place }) => {
      deps.directory.remember(place);
      return business.offer === "REDESIGN" && place.website
        ? auditSite(deps, business, place.website)
        : Promise.resolve();
    }),
  );
  const failures = audits.filter((audit) => audit.status === "rejected");
  for (const failure of failures) console.warn("Audit failed", failure.reason);

  return {
    category: target.category,
    zone: target.zone,
    found: candidates.length,
    auditFailures: failures.length,
  };
}

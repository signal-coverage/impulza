import { auditSite } from "@/src/application/auditSite";
import { findCandidates } from "@/src/application/findCandidates";
import { sendToBusiness } from "@/src/application/outbox";
import type { PlaceDirectory } from "@/src/application/placeDirectory";
import { firstMessageParams } from "@/src/domain/messages";
import { startOfArgentinaDay } from "@/src/domain/schedule";
import { canTransition } from "@/src/domain/state";
import { nextTargets } from "@/src/domain/targets";
import type { Business, BusinessState } from "@/src/domain/types";
import type { SiteAuditor } from "@/src/ports/auditor";
import type { Clock } from "@/src/ports/clock";
import { NotConfiguredError } from "@/src/ports/errors";
import type { Messenger } from "@/src/ports/messenger";
import type { PlacesClient, PlaceSummary } from "@/src/ports/places";
import type { BusinessPatch, Store } from "@/src/ports/store";

/** Refusals in a row that mean the problem is not the recipient. */
const MAX_FAILURES_IN_A_ROW = 3;

export interface DailyResult {
  contacted: number;
  unreachable: number;
  reason?: "PAUSED" | "CAP_REACHED" | "QUEUE_EXHAUSTED" | "SEND_FAILED";
}

interface Deps {
  store: Store;
  places: PlacesClient;
  auditor: SiteAuditor;
  clock: Clock;
  directory: PlaceDirectory;
  messenger: Messenger;
}

type Outcome = "CONTACTED" | "UNREACHABLE" | "SKIPPED" | "FAILED" | "PAUSED";

interface Prospect {
  business: Business;
  place: PlaceSummary | null;
}

/** Waiting businesses first, then new ones, searching only when needed. */
async function* prospects(deps: Deps): AsyncGenerator<Prospect> {
  const { store, directory } = deps;
  for (const business of await store.listBusinesses({ state: "NEW" })) {
    yield { business, place: await directory.get(business.placeId) };
  }
  for (const target of nextTargets(await store.listTargets())) {
    let found;
    try {
      found = await findCandidates(deps, target);
    } catch (error) {
      if (error instanceof NotConfiguredError) throw error;
      console.warn("Search failed", error);
      continue;
    }
    for (const candidate of found) {
      directory.remember(candidate.place);
      yield candidate;
    }
  }
}

/** Sent today, counting those that may have left. */
async function sentToday({ store, clock }: Deps): Promise<number> {
  const templates = await store.listMessages({
    direction: "OUT",
    kind: "TEMPLATE",
    since: startOfArgentinaDay(clock.now()),
  });
  return templates.filter(
    (m) => m.status === "SENT" || m.status === "SENDING",
  ).length;
}

/** Applies the patch, moving the state only if it is still allowed. */
async function advance(
  store: Store,
  id: string,
  state: BusinessState,
  patch: BusinessPatch = {},
) {
  const fresh = await store.getBusiness(id);
  if (!fresh) return;
  await store.updateBusiness(
    id,
    canTransition(fresh.state, state) ? { ...patch, state } : patch,
  );
}

/** Findings of a redesign, or null when there is nothing honest to say. */
async function findingsFor(
  deps: Deps,
  business: Business,
  place: PlaceSummary,
): Promise<string[] | null> {
  let audit = await deps.store.getAudit(business.id);
  if (!audit) {
    if (!place.website) return null;
    try {
      audit = await auditSite(deps, business, place.website);
    } catch (error) {
      if (error instanceof NotConfiguredError) throw error;
      console.warn("Audit failed", error);
      return null;
    }
  }
  if (audit.findings.length > 0) return audit.findings;
  await advance(deps.store, business.id, "LOST");
  return null;
}

async function contact(
  deps: Deps,
  { business, place }: Prospect,
): Promise<Outcome> {
  const { store, clock } = deps;
  const templates = await store.listMessages({
    businessId: business.id,
    direction: "OUT",
    kind: "TEMPLATE",
  });
  const sent = templates.find((m) => m.status === "SENT");
  if (sent) {
    // A previous run stopped before recording the contact.
    await advance(store, business.id, "CONTACTED", {
      contactedAt: sent.createdAt,
    });
    return "SKIPPED";
  }
  if (templates.some((m) => m.status === "SENDING")) return "SKIPPED";
  if (business.handoff || !business.phone || !place) return "SKIPPED";

  const findings =
    business.offer === "REDESIGN"
      ? await findingsFor(deps, business, place)
      : [];
  if (!findings) return "SKIPPED";

  const params = firstMessageParams({
    name: business.siteData?.name || place.name,
    offer: business.offer,
    findings,
  });
  const result = await sendToBusiness(
    deps,
    business,
    { kind: "TEMPLATE", params },
    "SYSTEM",
  );
  if (result.ok) {
    await advance(store, business.id, "CONTACTED", {
      contactedAt: clock.now(),
    });
    return "CONTACTED";
  }
  switch (result.reason) {
    case "PAUSED":
      return "PAUSED";
    case "OPTED_OUT":
      await advance(store, business.id, "OPTED_OUT");
      return "SKIPPED";
    case "NOT_ON_WHATSAPP":
      // In a test run the refused number is the owner's, not the business's.
      if ((await store.getSettings()).testRecipient) return "FAILED";
      await advance(store, business.id, "UNREACHABLE");
      return "UNREACHABLE";
    case "ALREADY_SENT":
      return "SKIPPED";
    default:
      return "FAILED";
  }
}

async function run(deps: Deps): Promise<DailyResult> {
  const settings = await deps.store.getSettings();
  const tally = { contacted: 0, unreachable: 0 };
  if (settings.paused) return { ...tally, reason: "PAUSED" };

  const queue = prospects(deps);
  let failures = 0;
  for (;;) {
    // Checked before pulling, so a full cap never triggers a search.
    if ((await sentToday(deps)) >= settings.dailyCap) {
      return { ...tally, reason: "CAP_REACHED" };
    }
    const next = await queue.next();
    if (next.done) return { ...tally, reason: "QUEUE_EXHAUSTED" };

    const outcome = await contact(deps, next.value);
    if (outcome === "PAUSED") return { ...tally, reason: "PAUSED" };
    if (outcome === "CONTACTED") tally.contacted += 1;
    if (outcome === "UNREACHABLE") tally.unreachable += 1;
    if (outcome === "FAILED") failures += 1;
    else if (outcome !== "SKIPPED") failures = 0;
    if (failures >= MAX_FAILURES_IN_A_ROW) {
      return { ...tally, reason: "SEND_FAILED" };
    }
  }
}

const running = new WeakMap<Store, Promise<DailyResult>>();

/**
 * Contacts businesses up to the daily cap. Overlapping calls in one process
 * share a run, so the cap holds.
 */
export function runDaily(deps: Deps): Promise<DailyResult> {
  let current = running.get(deps.store);
  if (!current) {
    current = run(deps).finally(() => running.delete(deps.store));
    running.set(deps.store, current);
  }
  return current;
}

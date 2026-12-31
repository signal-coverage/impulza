import { auditSite } from "@/src/application/auditSite";
import { findCandidates } from "@/src/application/findCandidates";
import type { Missing } from "@/src/domain/capability";
import { sendToBusiness, type OutboxDeps } from "@/src/application/outbox";
import type { PlaceDirectory } from "@/src/application/placeDirectory";
import { templateParams } from "@/src/domain/messages";
import {
  countSentToday,
  followUpDue,
  followUpShare,
  mayHaveLeft,
  purposeOf,
  templatesFor,
} from "@/src/domain/recontact";
import { startOfArgentinaDay } from "@/src/domain/schedule";
import { canTransition } from "@/src/domain/state";
import { nextTargets } from "@/src/domain/targets";
import type {
  Business,
  BusinessState,
  Message,
  Settings,
} from "@/src/domain/types";
import type { SiteAuditor } from "@/src/ports/auditor";
import type { Clock } from "@/src/ports/clock";
import { NotConfiguredError } from "@/src/ports/errors";
import type { PlacesClient, PlaceSummary } from "@/src/ports/places";
import type { BusinessPatch, Store } from "@/src/ports/store";

/** Refusals in a row that mean the problem is not the recipient. */
const MAX_FAILURES_IN_A_ROW = 3;

export interface DailyResult {
  contacted: number;
  unreachable: number;
  /** Second messages to businesses that never replied, when there were any. */
  followedUp?: number;
  /** WhatsApp kept refusing the follow-up, so they were left for later. */
  followUpsFailed?: true;
  reason?:
    | "PAUSED"
    | "CAP_REACHED"
    | "QUEUE_EXHAUSTED"
    | "SEND_FAILED"
    /** A key that sending needs is not set, so nothing was tried. */
    | "NOT_CONFIGURED";
}

interface Deps extends OutboxDeps {
  places: PlacesClient;
  auditor: SiteAuditor;
  clock: Clock;
  directory: PlaceDirectory;
  /** What their missing keys turn off. */
  missing?(settings: Settings): Missing;
}

type Outcome = "CONTACTED" | "UNREACHABLE" | "SKIPPED" | "FAILED" | "PAUSED";

interface Prospect {
  business: Business;
  place: PlaceSummary | null;
}

/** Waiting businesses first, then new ones, searching only when needed. */
async function* prospects(
  deps: Deps,
  canSearch: boolean,
): AsyncGenerator<Prospect> {
  const { store, directory } = deps;
  for (const business of await store.listBusinesses({ state: "NEW" })) {
    yield { business, place: await directory.get(business.placeId) };
  }
  const targets = canSearch ? nextTargets(await store.listTargets()) : [];
  for (const target of targets) {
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
  return countSentToday(templates, clock.now());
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

/** A redesign is only offered when the audit found something to improve. */
async function hasSomethingToImprove(
  deps: Deps,
  business: Business,
  place: PlaceSummary,
): Promise<boolean> {
  let audit = await deps.store.getAudit(business.id);
  if (!audit) {
    if (!place.website) return false;
    try {
      audit = await auditSite(deps, business, place.website);
    } catch (error) {
      if (error instanceof NotConfiguredError) throw error;
      console.warn("Audit failed", error);
      return false;
    }
  }
  if (audit.findings.length > 0) return true;
  await advance(deps.store, business.id, "LOST");
  return false;
}

async function contact(
  deps: Deps,
  { business, place }: Prospect,
): Promise<Outcome> {
  const { store, clock } = deps;
  // First messages only: a later template says nothing about the first.
  const templates = templatesFor(
    await store.listMessages({
      businessId: business.id,
      direction: "OUT",
      kind: "TEMPLATE",
    }),
    "FIRST",
  );
  const sent = templates.find((m) => m.status === "SENT");
  if (sent) {
    // A previous run stopped before recording the contact.
    await advance(store, business.id, "CONTACTED", {
      contactedAt: sent.createdAt,
    });
    return "SKIPPED";
  }
  if (templates.some(mayHaveLeft)) return "SKIPPED";
  if (business.handoff || !business.phone || !place) return "SKIPPED";

  if (
    business.offer === "REDESIGN" &&
    !(await hasSomethingToImprove(deps, business, place))
  ) {
    return "SKIPPED";
  }

  const params = templateParams({
    name: business.siteData?.name || place.name,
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

/** Who is due a follow-up, the longest waiting first. */
async function dueFollowUps(
  { store, clock }: Deps,
  { testRecipient }: Settings,
  messages: Message[],
): Promise<Business[]> {
  const history = new Map<string, Message[]>();
  for (const message of messages) {
    const own = history.get(message.businessId);
    if (own) own.push(message);
    else history.set(message.businessId, [message]);
  }
  const context = { now: clock.now(), testRecipient };
  const firstSent = (business: Business) =>
    templatesFor(history.get(business.id) ?? [], "FIRST")[0].createdAt;
  return (await store.listBusinesses({ state: "CONTACTED" }))
    .filter((b) => followUpDue(b, history.get(b.id) ?? [], context))
    .sort((a, b) => firstSent(a).getTime() - firstSent(b).getTime());
}

/** Writes once more to businesses that never replied. */
async function followUp(
  deps: Deps,
  settings: Settings,
  tally: DailyResult,
): Promise<"PAUSED" | null> {
  const { store, clock, directory } = deps;
  const messages = await store.listMessages();
  const today = messages.filter((m) => purposeOf(m) === "FOLLOW_UP");
  // Room left today, so no name is looked up, and billed, for nothing.
  let room = Math.min(
    settings.dailyCap - countSentToday(messages, clock.now()),
    followUpShare(settings.dailyCap) - countSentToday(today, clock.now()),
  );
  let failures = 0;
  for (const { id, placeId } of await dueFollowUps(deps, settings, messages)) {
    if (room <= 0) break;
    // It may have been deleted or have changed since the list was read.
    const business = await store.getBusiness(id);
    if (!business) continue;
    const name =
      business.siteData?.name || (await directory.get(placeId))?.name;
    if (!name) continue;

    const result = await sendToBusiness(
      deps,
      business,
      {
        kind: "TEMPLATE",
        purpose: "FOLLOW_UP",
        params: templateParams({ name }),
      },
      "SYSTEM",
    );
    if (result.ok) {
      room -= 1;
      failures = 0;
      tally.followedUp = (tally.followedUp ?? 0) + 1;
      continue;
    }
    switch (result.reason) {
      case "PAUSED":
        return "PAUSED";
      case "CAP_REACHED":
        return null;
      case "OPTED_OUT":
        await advance(store, id, "OPTED_OUT");
        break;
      case "NOT_ON_WHATSAPP":
        // The first message reached it. In a test run the number is ours.
        if (settings.testRecipient) failures += 1;
        break;
      case "TRANSIENT":
      case "REJECTED":
        failures += 1;
        break;
    }
    if (failures >= MAX_FAILURES_IN_A_ROW) {
      tally.followUpsFailed = true;
      break;
    }
  }
  return null;
}

async function run(deps: Deps): Promise<DailyResult> {
  const settings = await deps.store.getSettings();
  const tally: DailyResult = { contacted: 0, unreachable: 0 };
  if (settings.paused) return { ...tally, reason: "PAUSED" };
  const missing = deps.missing?.(settings);
  if (missing?.send.length) return { ...tally, reason: "NOT_CONFIGURED" };
  // Before the new ones, with a share of the cap, so both get their turn.
  if (
    settings.followUpEnabled &&
    (await followUp(deps, settings, tally)) === "PAUSED"
  ) {
    return { ...tally, reason: "PAUSED" };
  }

  const queue = prospects(deps, !missing?.search.length);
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

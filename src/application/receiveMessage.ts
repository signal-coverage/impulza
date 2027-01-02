import type { OwnerAlerts } from "@/src/application/ownerAlerts";
import { DAY_MS } from "@/src/domain/aiLimits";
import { asksForDeletion, asksToStop } from "@/src/domain/deletionRequest";
import {
  inboundPlaceId,
  UNKNOWN_CATEGORY,
  UNKNOWN_ZONE,
} from "@/src/domain/inbound";
import { isOptOutText } from "@/src/domain/optOut";
import { answersNoToEmail } from "@/src/domain/payerEmail";
import { senderPhone } from "@/src/domain/sender";
import { canTransition } from "@/src/domain/state";
import type { Business } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { BusinessPatch, Store } from "@/src/ports/store";

export interface InboundMessage {
  /** WhatsApp id of the sender: digits, no plus. */
  from: string;
  externalId: string;
  kind: "TEXT" | "IMAGE";
  body: string;
  mediaId?: string;
  sentAt?: Date;
}

export interface Received {
  businessId: string;
  messageId: string;
  /** Whether the sales agent may answer this message. */
  reply: boolean;
}

/** In a test run the owner answers for the business messaged last. */
async function lastMessaged(store: Store): Promise<Business | null> {
  const outbound = await store.listMessages({ direction: "OUT" });
  const last = outbound.filter((m) => m.status !== "FAILED").at(-1);
  return last ? store.getBusiness(last.businessId) : null;
}

/**
 * A lead for a number we never wrote to. Its placeId comes from the number, so
 * simultaneous first messages end in one.
 */
async function leadFor(
  store: Store,
  phone: string,
  now: Date,
): Promise<Business | null> {
  const placeId = inboundPlaceId(phone);
  const created = await store.insertBusiness({
    placeId,
    state: "REPLIED",
    offer: "LANDING",
    category: UNKNOWN_CATEGORY,
    zone: UNKNOWN_ZONE,
    phone,
    siteData: null,
    handoff: false,
    contactedAt: null,
    createdAt: now,
  });
  return created ?? store.findBusinessByPlaceId(placeId);
}

/** A bare "no" to our email question is an answer, not an opt-out. */
async function answersOurQuestion(
  store: Store,
  business: Business | null,
  body: string,
): Promise<boolean> {
  if (!business) return false;
  const messages = await store.listMessages({ businessId: business.id });
  return answersNoToEmail(body, messages);
}

async function applyState(
  store: Store,
  business: Business,
  optOut: boolean,
): Promise<void> {
  const patch: BusinessPatch = {};
  let { state } = business;
  // A send that never confirmed did leave: the client is answering it.
  if (state === "NEW") {
    const [template] = (
      await store.listMessages({
        businessId: business.id,
        direction: "OUT",
        kind: "TEMPLATE",
      })
    ).filter((m) => m.status === "SENDING" || m.status === "SENT");
    if (template) {
      patch.contactedAt = template.createdAt;
      state = "CONTACTED";
    }
  }

  const next = optOut ? "OPTED_OUT" : "REPLIED";
  if (canTransition(state, next)) patch.state = next;
  if (Object.keys(patch).length > 0) {
    await store.updateBusiness(business.id, patch);
  }
}

/**
 * A deletion request has a legal deadline: the chat waits for the owner, who is
 * emailed once a day at most.
 */
async function flagDeletion(
  deps: { store: Store; alerts?: OwnerAlerts },
  businessId: string,
  messageId: string,
  now: Date,
): Promise<void> {
  const { store, alerts } = deps;
  await store.updateBusiness(businessId, { handoff: true });
  const said = await store.listMessages({ businessId, direction: "IN" });
  const askedToday = said.some(
    (m) =>
      m.id !== messageId &&
      asksForDeletion(m.body) &&
      now.getTime() - m.createdAt.getTime() < DAY_MS,
  );
  if (!askedToday) {
    await alerts?.send({ kind: "DELETION_REQUEST", businessId });
  }
}

/**
 * Records a client message, adding whoever writes for the first time. Returns
 * null when it was already recorded, or when a number we do not know asks to be
 * left alone or opted out before. It never sends anything.
 */
export async function receiveMessage(
  deps: { store: Store; clock: Clock; alerts?: OwnerAlerts },
  inbound: InboundMessage,
): Promise<Received | null> {
  const { store, clock } = deps;
  const { externalId, kind, body, mediaId } = inbound;
  if (await store.findMessageByExternalId(externalId)) return null;

  const now = clock.now();
  const phone = senderPhone(inbound.from);
  const deletion = asksForDeletion(body);
  const { testRecipient } = await store.getSettings();
  const known =
    phone === testRecipient
      ? await lastMessaged(store)
      : await store.findBusinessByPhone(phone);
  // A deletion request is never classified, so an opt-out in it counts here.
  const optOut =
    (kind === "TEXT" &&
      isOptOutText(body) &&
      !(await answersOurQuestion(store, known, body))) ||
    (deletion && asksToStop(body));

  // Recorded first and idempotent: a redelivery cannot lose an opt-out.
  if (optOut) {
    await store.addOptOut({
      phone: known?.phone ?? phone,
      createdAt: now,
    });
  }
  const mayJoin =
    !known && !optOut && !deletion && !(await store.isOptedOut(phone));
  const business = known ?? (mayJoin ? await leadFor(store, phone, now) : null);
  if (!business) return null;
  await applyState(store, business, optOut);

  const saved = await store.insertMessage({
    businessId: business.id,
    direction: "IN",
    author: "CLIENT",
    kind,
    body,
    externalId,
    status: "RECEIVED",
    createdAt: inbound.sentAt && inbound.sentAt < now ? inbound.sentAt : now,
    ...(mediaId ? { mediaId } : {}),
    // It is us playing the client: the funnel leaves it out.
    ...(phone === testRecipient ? { test: true as const } : {}),
  });
  if (!saved) return null;
  // Deleted while this was being recorded: it goes with the rest.
  if (!(await store.getBusiness(business.id))) {
    await store.eraseBusinessData(business.id);
    return null;
  }

  if (deletion) await flagDeletion(deps, business.id, saved.id, now);

  const optedOut =
    business.state === "OPTED_OUT" ||
    (business.phone !== null && (await store.isOptedOut(business.phone)));
  return {
    businessId: business.id,
    messageId: saved.id,
    reply: !deletion && !optedOut && !business.handoff,
  };
}

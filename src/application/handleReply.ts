/**
 * Answers a client message with the sales agent. Running it twice for the same
 * message sends one reply, and it never sends what it cannot stand behind.
 */
import { advanceBusiness } from "@/src/application/advanceBusiness";
import { appBaseUrl } from "@/src/application/appUrl";
import { createAgentTools } from "@/src/application/agentTools";
import { storeClientPhotos } from "@/src/application/clientPhotos";
import { sendToBusiness } from "@/src/application/outbox";
import { priceFor } from "@/src/domain/price";
import type { Business, Message } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { FileStorage } from "@/src/ports/files";
import type { Messenger } from "@/src/ports/messenger";
import type { Payments } from "@/src/ports/payments";
import type { SalesAi } from "@/src/ports/salesAi";
import type { Store } from "@/src/ports/store";

interface Deps {
  store: Store;
  clock: Clock;
  messenger: Messenger;
  ai: SalesAi;
  files: FileStorage;
  payments: Payments;
  env: { production: boolean; appUrl?: string };
}

const LINK = /(?:https?:\/\/|www\.)[^\s<>()]+/gi;

const isPending = (m: Message) =>
  m.direction === "IN" && m.status === "RECEIVED";

async function mayAnswer(store: Store, business: Business): Promise<boolean> {
  if (business.handoff || business.state === "OPTED_OUT") return false;
  return !business.phone || !(await store.isOptedOut(business.phone));
}

/** Unanswered client messages, oldest first. */
async function pendingOf(store: Store, businessId: string) {
  const inbound = await store.listMessages({ businessId, direction: "IN" });
  return inbound.filter(isPending);
}

/** The links this business was already given. */
async function knownLinks(deps: Deps, businessId: string): Promise<string[]> {
  const base = appBaseUrl(deps.env);
  const [previews, orders] = await Promise.all([
    deps.store.listPreviews(businessId),
    deps.store.listOrders({ businessId }),
  ]);
  return [
    ...previews.map((preview) => `${base}/p/${preview.token}`),
    ...orders.flatMap((order) => order.paymentUrl ?? []),
  ];
}

const linksIn = (text: string) =>
  (text.match(LINK) ?? []).map((link) => link.replace(/[.,;:!?"'»]+$/, ""));

export async function handleReply(
  deps: Deps,
  businessId: string,
  messageId: string,
): Promise<void> {
  const { store, ai } = deps;
  const message = await store.getMessage(messageId);
  if (!message || message.businessId !== businessId || !isPending(message)) {
    return;
  }
  const business = await store.getBusiness(businessId);
  if (!business || !(await mayAnswer(store, business))) return;

  const pending = await pendingOf(store, businessId);
  // A newer message answers this one too.
  if (pending.at(-1)?.id !== messageId) return;
  const settings = await store.getSettings();
  if (settings.paused) return;

  const markPending = async (status: "HANDLED" | "RECEIVED") => {
    for (const { id } of pending) await store.updateMessage(id, { status });
  };
  const handOff = async () => {
    await store.updateBusiness(businessId, { handoff: true });
  };

  const { tools, result } = createAgentTools(deps, businessId);
  let text: string;
  try {
    await storeClientPhotos(deps, businessId, pending);
    const said = pending
      .filter((m) => m.kind === "TEXT")
      .map((m) => m.body)
      .join("\n");
    if (said) {
      const intent = await ai.classify(said);
      if (intent === "HUMAN") return handOff();
      if (intent === "OPT_OUT") {
        await tools.markOptOut();
        return markPending("HANDLED");
      }
    }

    const earlier = (await store.listMessages({ businessId })).filter(
      (m) => m.status !== "FAILED" && !pending.some((p) => p.id === m.id),
    );
    text = await ai.reply({
      business: (await store.getBusiness(businessId))!,
      history: [...earlier, ...pending],
      priceArs: priceFor(business.offer, settings),
      findings: (await store.getAudit(businessId))?.findings ?? [],
      tools,
    });
  } catch (error) {
    console.warn("The sales agent failed", businessId, error);
    return handOff();
  }

  const made = result();
  if (made.optedOut) return markPending("HANDLED");
  if (made.handedOff) return;
  // Things may have changed while the agent was thinking.
  const fresh = await store.getBusiness(businessId);
  if (!fresh || !(await mayAnswer(store, fresh))) return;
  if ((await pendingOf(store, businessId)).at(-1)?.id !== messageId) return;

  let body = text.trim();
  if (!body) return handOff();
  // A link written by the model could point anywhere.
  const known = await knownLinks(deps, businessId);
  if (linksIn(body).some((link) => !known.includes(link))) return handOff();
  for (const link of [made.previewUrl, made.paymentUrl]) {
    if (link && !body.includes(link)) body = `${body}\n${link}`;
  }

  // Claimed before sending: a crash here must not end in two replies.
  await markPending("HANDLED");
  const outcome = await sendToBusiness(
    deps,
    fresh,
    { kind: "TEXT", body },
    "AGENT",
  );
  if (outcome.ok) {
    if (made.previewUrl) {
      await advanceBusiness(store, businessId, "PREVIEW_SENT");
    }
    return;
  }
  if (outcome.reason === "PAUSED") return markPending("RECEIVED");
  if (outcome.reason !== "OPTED_OUT") await handOff();
}

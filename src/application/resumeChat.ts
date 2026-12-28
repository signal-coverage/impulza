/** The owner's way back into a chat whose 24 hour window closed. */
import {
  sendToBusiness,
  type OutboxDeps,
  type SendOutcome,
} from "@/src/application/outbox";
import type { PlaceDirectory } from "@/src/application/placeDirectory";
import { templateParams } from "@/src/domain/messages";

export type ResumeOutcome = SendOutcome | { ok: false; reason: "NO_NAME" };

/** Sends the resume template. Returns null when there is no such business. */
export async function resumeChat(
  deps: OutboxDeps & { directory: PlaceDirectory },
  businessId: string,
): Promise<ResumeOutcome | null> {
  const business = await deps.store.getBusiness(businessId);
  if (!business) return null;
  const name =
    business.siteData?.name ||
    (await deps.directory.get(business.placeId))?.name;
  if (!name) return { ok: false, reason: "NO_NAME" };
  return sendToBusiness(
    deps,
    business,
    { kind: "TEMPLATE", purpose: "RESUME", params: templateParams({ name }) },
    "OWNER",
  );
}

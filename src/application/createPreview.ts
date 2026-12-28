import { appBaseUrl } from "@/src/application/appUrl";
import { designForPreview } from "@/src/domain/design";
import { randomToken } from "@/src/domain/token";
import type { SiteData } from "@/src/domain/types";
import type { Clock } from "@/src/ports/clock";
import type { Store } from "@/src/ports/store";

export const PREVIEW_DAYS = 15;
const DAY_MS = 24 * 60 * 60_000;

export async function createPreview(
  deps: {
    store: Store;
    clock: Clock;
    env: { production: boolean; appUrl?: string };
  },
  businessId: string,
  data: SiteData,
): Promise<{ token: string; url: string }> {
  const { store, clock, env } = deps;
  const base = appBaseUrl(env);
  const business = await store.getBusiness(businessId);
  if (!business) throw new Error(`Business ${businessId} not found`);
  const previous = (await store.listPreviews(businessId)).at(-1);

  const token = randomToken();
  const createdAt = clock.now();
  await store.insertPreview({
    token,
    businessId,
    // Fixed with the preview, and what is delivered is its latest one.
    data: { ...data, design: designForPreview(business, previous?.data) },
    createdAt,
    expiresAt: new Date(createdAt.getTime() + PREVIEW_DAYS * DAY_MS),
  });
  return { token, url: `${base}/p/${token}` };
}

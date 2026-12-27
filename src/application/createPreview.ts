import { appBaseUrl } from "@/src/application/appUrl";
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
  if (!(await store.getBusiness(businessId))) {
    throw new Error(`Business ${businessId} not found`);
  }

  const token = randomToken();
  const createdAt = clock.now();
  await store.insertPreview({
    token,
    businessId,
    data,
    createdAt,
    expiresAt: new Date(createdAt.getTime() + PREVIEW_DAYS * DAY_MS),
  });
  return { token, url: `${base}/p/${token}` };
}

import { canTransition } from "@/src/domain/state";
import type { BusinessState } from "@/src/domain/types";
import type { Store } from "@/src/ports/store";

/**
 * Moves a business along the given states, taking only the steps that are
 * allowed from where it is now.
 */
export async function advanceBusiness(
  store: Store,
  businessId: string,
  ...path: BusinessState[]
): Promise<void> {
  const business = await store.getBusiness(businessId);
  if (!business) return;
  let { state } = business;
  for (const next of path) {
    if (canTransition(state, next)) state = next;
  }
  if (state !== business.state) {
    await store.updateBusiness(businessId, { state });
  }
}

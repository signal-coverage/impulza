/**
 * Deletes a business, as the privacy policy promises: its phone, conversation,
 * data, photos, previews and site ZIP. The number stays on the opt-out list and
 * what was paid stays on record.
 */
import { clientFilesPrefix } from "@/src/application/clientPhotos";
import { deliveryKey } from "@/src/application/deliverOrder";
import { closePending } from "@/src/application/optOut";
import type { Clock } from "@/src/ports/clock";
import type { FileStorage } from "@/src/ports/files";
import type { Store } from "@/src/ports/store";

interface Deps {
  store: Store;
  files: FileStorage;
  clock: Clock;
}

async function removeFiles({ store, files }: Deps, businessId: string) {
  await files.removeByPrefix(clientFilesPrefix(businessId));
  for (const { id } of await store.listOrders({ businessId })) {
    await files.removeByPrefix(deliveryKey(id));
  }
}

/**
 * Returns false when there is no such business. It stays listed until all the
 * rest is gone, so a run that failed can be repeated.
 */
export async function deleteBusiness(
  deps: Deps,
  businessId: string,
): Promise<boolean> {
  const { store, clock } = deps;
  const business = await store.getBusiness(businessId);
  if (!business) return false;

  // First: from here on nothing is sent to it, and no search adds it back.
  if (business.phone) {
    await store.addOptOut({ phone: business.phone, createdAt: clock.now() });
  }
  // Zoe answers what is pending, even for an opted-out number.
  await closePending(store, businessId);
  // Twice: a job already running may write while the first pass runs.
  for (let pass = 0; pass < 2; pass += 1) {
    await removeFiles(deps, businessId);
    await store.eraseBusinessData(businessId);
  }
  await store.removeBusiness(businessId);
  return true;
}

import { zipSync } from "fflate";
import { advanceBusiness } from "@/src/application/advanceBusiness";
import { appBaseUrl } from "@/src/application/appUrl";
import { inlinePhotos } from "@/src/application/clientPhotos";
import { sendToBusiness } from "@/src/application/outbox";
import {
  handOffToOwner,
  type OwnerAlerts,
} from "@/src/application/ownerAlerts";
import type { Missing } from "@/src/domain/capability";
import { isFullyReversed } from "@/src/domain/reversal";
import type { Order, Settings } from "@/src/domain/types";
import { renderSite } from "@/src/render/renderSite";
import type { Clock } from "@/src/ports/clock";
import type { FileStorage } from "@/src/ports/files";
import type { Messenger } from "@/src/ports/messenger";
import type { Store } from "@/src/ports/store";

export const deliveryKey = (orderId: string) => `deliveries/${orderId}.zip`;

const deliveryMessage = (url: string) =>
  `¡Gracias por tu pago! Ya podés descargar tu sitio web desde este enlace privado: ${url}\nZoe, de Impulza`;

/** Zips and stores the final site. Null when there is no preview to build. */
export async function buildDelivery(
  deps: { store: Store; files: FileStorage },
  order: Order,
): Promise<Uint8Array | null> {
  const { store, files } = deps;
  const preview = (await store.listPreviews(order.businessId)).at(-1);
  if (!preview) return null;

  const site = await renderSite(await inlinePhotos(files, preview.data));
  const zip = zipSync(
    Object.fromEntries(
      site.map(({ path, content }) => [
        path,
        typeof content === "string"
          ? new TextEncoder().encode(content)
          : new Uint8Array(content),
      ]),
    ),
  );
  await files.put(deliveryKey(order.id), zip, "application/zip");
  // The business may have been deleted while the page was built.
  if ((await store.listPreviews(order.businessId)).length === 0) {
    await files.removeByPrefix(deliveryKey(order.id));
    return null;
  }
  return zip;
}

/**
 * Sends the download link of a paid order. Safe to run again: the link never
 * leaves twice. It throws when trying later may work.
 */
export async function deliverOrder(
  deps: {
    store: Store;
    files: FileStorage;
    messenger: Messenger;
    clock: Clock;
    env: { production: boolean; appUrl?: string };
    alerts?: OwnerAlerts;
    /** What their missing keys turn off. */
    missing?(settings: Settings): Missing;
  },
  orderId: string,
): Promise<void> {
  const { store, env } = deps;
  const order = await store.getOrder(orderId);
  if (order?.status !== "PAID" || isFullyReversed(order)) return;
  const business = await store.getBusiness(order.businessId);
  if (!business) return;

  const url = `${appBaseUrl(env)}/d/${order.downloadToken}`;
  const handOff = () => handOffToOwner(deps, business.id);
  const delivered = async () => {
    await store.updateOrder(order.id, { status: "DELIVERED" });
    await advanceBusiness(store, business.id, "DELIVERED");
  };

  const earlier = (
    await store.listMessages({ businessId: business.id, direction: "OUT" })
  ).filter((m) => m.body.includes(url));
  if (earlier.some((m) => m.status === "SENT")) return delivered();
  // It may have left: only the owner can tell.
  if (earlier.some((m) => m.status === "SENDING")) return handOff();

  if (!(await buildDelivery(deps, order))) return handOff();
  // The money may have gone back while the site was built.
  const latest = await store.getOrder(orderId);
  if (!latest || isFullyReversed(latest)) return;
  // The link is theirs to send by hand: trying again would not set the key.
  if (deps.missing?.(await store.getSettings()).send.length) return handOff();

  const result = await sendToBusiness(
    deps,
    business,
    { kind: "TEXT", body: deliveryMessage(url) },
    "SYSTEM",
  );
  if (result.ok) return delivered();
  switch (result.reason) {
    // The panel shows the download link.
    case "PAUSED":
    case "OPTED_OUT":
      return;
    case "TRANSIENT":
      throw new Error(`Delivery of order ${order.id} did not go through`);
    default:
      return handOff();
  }
}

/**
 * For a delivery whose job ran out of retries: the client paid and has
 * nothing, so the owner takes the chat and is told, whoever held it before.
 */
export async function giveUpDelivery(
  deps: { store: Store; alerts?: OwnerAlerts },
  orderId: string,
): Promise<void> {
  const order = await deps.store.getOrder(orderId);
  if (order?.status !== "PAID" || isFullyReversed(order)) return;
  const business = await deps.store.getBusiness(order.businessId);
  if (!business) return;
  await deps.store.updateBusiness(business.id, { handoff: true });
  await deps.alerts?.send({
    kind: "DELIVERY_FAILED",
    businessId: business.id,
    orderId,
  });
}

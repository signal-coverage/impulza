/** The private download of a paid site. */
import { buildDelivery, deliveryKey } from "@/src/application/deliverOrder";
import type { FileStorage } from "@/src/ports/files";
import type { Store } from "@/src/ports/store";

const PRIVATE = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

const notFound = () =>
  new Response("No encontramos esta descarga.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE },
  });

export async function downloadResponse(
  deps: { store: Store; files: FileStorage },
  token: string,
): Promise<Response> {
  const order = await deps.store.findOrderByDownloadToken(token);
  if (!order || order.status === "PENDING") return notFound();
  const zip =
    (await deps.files.get(deliveryKey(order.id))) ??
    (await buildDelivery(deps, order));
  if (!zip) return notFound();
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="sitio-web.zip"',
      ...PRIVATE,
    },
  });
}

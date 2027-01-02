/**
 * Photos the client sends. The site data keeps a `stored:<key>` reference; the
 * renderer gets them back as data URIs so the delivered ZIP needs no server.
 */
import type { Message, SiteData } from "@/src/domain/types";
import type { FileStorage } from "@/src/ports/files";
import type { Messenger } from "@/src/ports/messenger";
import type { Store } from "@/src/ports/store";

export const MAX_PHOTOS = 8;
const MAX_BYTES = 5 * 1024 * 1024;
const PREFIX = "stored:";

/** Where everything a client sent is kept. */
export const clientFilesPrefix = (businessId: string) =>
  `clients/${businessId}/`;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MIME_TYPES = Object.fromEntries(
  Object.entries(EXTENSIONS).map(([mime, extension]) => [extension, mime]),
);

export async function storeClientPhotos(
  deps: { store: Store; messenger: Messenger; files: FileStorage },
  businessId: string,
  messages: Message[],
): Promise<void> {
  const { store, messenger, files } = deps;
  for (const { id, kind, mediaId } of messages) {
    if (kind !== "IMAGE" || !mediaId) continue;
    const business = await store.getBusiness(businessId);
    if (!business) return;
    const photos = business.siteData?.photos ?? [];
    if (photos.length >= MAX_PHOTOS) return;
    const base = `${clientFilesPrefix(businessId)}${id}.`;
    if (photos.some((photo) => photo.startsWith(PREFIX + base))) continue;

    const optedOut = async () =>
      Boolean(business.phone && (await store.isOptedOut(business.phone)));
    // Who had opted out before writing is in a conversation they started.
    const wasOptedOut = await optedOut();
    const { bytes, mime } = await messenger.downloadMedia(mediaId);
    const extension = EXTENSIONS[mime];
    if (!extension || bytes.length > MAX_BYTES) continue;
    const key = base + extension;
    await files.put(key, bytes, mime);
    // Deleting a business opts its number out first: a photo that arrived
    // meanwhile is taken back.
    const gone = !(await store.getBusiness(businessId));
    if (gone || (!wasOptedOut && (await optedOut()))) {
      await files.removeByPrefix(key);
      return;
    }
    await store.updateBusiness(businessId, {
      siteData: { ...business.siteData, photos: [...photos, PREFIX + key] },
    });
  }
}

/** Missing files are left out. */
export async function inlinePhotos(
  files: FileStorage,
  data: SiteData,
): Promise<SiteData> {
  const photos = await Promise.all(
    data.photos.map(async (photo) => {
      if (!photo.startsWith(PREFIX)) return photo;
      const key = photo.slice(PREFIX.length);
      const bytes = await files.get(key);
      const mime = MIME_TYPES[key.slice(key.lastIndexOf(".") + 1)];
      if (!bytes || !mime) return null;
      return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
    }),
  );
  return { ...data, photos: photos.filter((photo) => photo !== null) };
}

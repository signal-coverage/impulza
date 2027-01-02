import { describe, expect, it, vi } from "vitest";
import { createFakeMessenger } from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import {
  inlinePhotos,
  MAX_PHOTOS,
  storeClientPhotos,
} from "@/src/application/clientPhotos";
import { business, message, outreach } from "@/src/application/testFixtures";
import type { SiteData } from "@/src/domain/types";

const image = (id: string, mediaId = `media-${id}`) =>
  message("b1", {
    id,
    direction: "IN",
    author: "CLIENT",
    kind: "IMAGE",
    body: "",
    status: "RECEIVED",
    mediaId,
  });

function setup(mime = "image/jpeg", size = 4) {
  const messenger = createFakeMessenger();
  messenger.downloadMedia = vi.fn(async () => ({
    bytes: new Uint8Array(size).fill(7),
    mime,
  }));
  return {
    ...outreach({ businesses: [business("b1")] }, messenger),
    files: createMemoryFiles(),
  };
}

const photosOf = async (deps: ReturnType<typeof setup>) =>
  (await deps.store.getBusiness("b1"))?.siteData?.photos ?? [];

describe("storeClientPhotos", () => {
  it("stores each image and lists it in the site data", async () => {
    const deps = setup();
    await storeClientPhotos(deps, "b1", [image("m1"), message("b1")]);
    expect(await photosOf(deps)).toEqual(["stored:clients/b1/m1.jpg"]);
    expect(await deps.files.get("clients/b1/m1.jpg")).toHaveLength(4);
    expect(deps.messenger.downloadMedia).toHaveBeenCalledWith("media-m1");
  });

  it("does not add the same image twice and keeps other data", async () => {
    const deps = setup("image/png");
    await deps.store.updateBusiness("b1", { siteData: { name: "La Espiga" } });
    await storeClientPhotos(deps, "b1", [image("m1")]);
    await storeClientPhotos(deps, "b1", [image("m1"), image("m2")]);
    expect((await deps.store.getBusiness("b1"))?.siteData).toEqual({
      name: "La Espiga",
      photos: ["stored:clients/b1/m1.png", "stored:clients/b1/m2.png"],
    });
  });

  it.each([
    ["another type", "image/svg+xml", 4],
    ["a file over 5 MB", "image/jpeg", 5 * 1024 * 1024 + 1],
  ])("ignores %s", async (_, mime, size) => {
    const deps = setup(mime, size);
    await storeClientPhotos(deps, "b1", [image("m1")]);
    expect(await photosOf(deps)).toEqual([]);
  });

  it("stops at the photo limit", async () => {
    const deps = setup();
    const many = Array.from({ length: MAX_PHOTOS + 2 }, (_, i) =>
      image(`m${i}`),
    );
    await storeClientPhotos(deps, "b1", many);
    expect(await photosOf(deps)).toHaveLength(MAX_PHOTOS);
  });
});

describe("inlinePhotos", () => {
  it("turns stored photos into data URIs and keeps the rest", async () => {
    const files = createMemoryFiles();
    await files.put("clients/b1/a.jpg", new Uint8Array([1, 2]), "image/jpeg");
    const data = {
      photos: [
        "stored:clients/b1/a.jpg",
        "stored:clients/b1/gone.png",
        "https://example.com/b.png",
      ],
    } as SiteData;
    expect((await inlinePhotos(files, data)).photos).toEqual([
      "data:image/jpeg;base64,AQI=",
      "https://example.com/b.png",
    ]);
  });
});

describe("a photo from a client who opted out", () => {
  const optOut = { phone: "+5491123456789", createdAt: new Date() };

  it("is kept when they wrote again on their own", async () => {
    const deps = setup();
    await deps.store.addOptOut(optOut);
    await storeClientPhotos(deps, "b1", [image("m1")]);
    expect(await photosOf(deps)).toEqual(["stored:clients/b1/m1.jpg"]);
  });

  it("is taken back when they opt out while it downloads", async () => {
    const deps = setup();
    deps.messenger.downloadMedia = async () => {
      await deps.store.addOptOut(optOut);
      return { bytes: new Uint8Array(4), mime: "image/jpeg" };
    };
    await storeClientPhotos(deps, "b1", [image("m1")]);
    expect(await deps.files.get("clients/b1/m1.jpg")).toBeNull();
  });
});

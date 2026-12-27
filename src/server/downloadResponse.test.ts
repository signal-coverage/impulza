import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import type { MemoryData } from "@/src/adapters/memory/store";
import { business, hoursAgo, outreach } from "@/src/application/testFixtures";
import type { Order, OrderStatus, SiteData } from "@/src/domain/types";
import { downloadResponse } from "@/src/server/downloadResponse";

const order = (status: OrderStatus) =>
  ({
    id: "o1",
    businessId: "b1",
    status,
    downloadToken: "d1",
    createdAt: hoursAgo(1),
  }) as Order;

const data: SiteData = {
  name: "La Espiga",
  tagline: "",
  description: "",
  services: [],
  hours: "",
  address: "",
  whatsapp: "",
  photos: [],
  category: "bakery",
};

function setup(status: OrderStatus, records: MemoryData = {}) {
  return {
    ...outreach({
      businesses: [business("b1")],
      orders: [order(status)],
      previews: [
        {
          token: "t1",
          businessId: "b1",
          data,
          createdAt: hoursAgo(2),
          // An expired preview does not take away what was paid.
          expiresAt: hoursAgo(1),
        },
      ],
      ...records,
    }),
    files: createMemoryFiles(),
  };
}

describe("downloadResponse", () => {
  it("answers 404 until the order is paid", async () => {
    const deps = setup("PENDING");
    await deps.files.put("deliveries/o1.zip", new Uint8Array([1]), "x");
    expect((await downloadResponse(deps, "d1")).status).toBe(404);
  });

  it("answers 404 for an unknown token", async () => {
    expect((await downloadResponse(setup("PAID"), "nope")).status).toBe(404);
  });

  it.each(["PAID", "DELIVERED"] as const)(
    "serves the ZIP of a %s order",
    async (status) => {
      const response = await downloadResponse(setup(status), "d1");
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/zip");
      expect(response.headers.get("content-disposition")).toBe(
        'attachment; filename="sitio-web.zip"',
      );
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      const entries = unzipSync(
        new Uint8Array(await response.arrayBuffer()),
      );
      expect(Object.keys(entries).sort()).toEqual([
        "index.html",
        "styles.css",
      ]);
    },
  );

  it("serves the stored delivery as it was", async () => {
    const deps = setup("DELIVERED");
    await deps.files.put("deliveries/o1.zip", new Uint8Array([9, 9]), "x");
    const response = await downloadResponse(deps, "d1");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([9, 9]),
    );
  });

  it("answers 404 when there is nothing to build", async () => {
    const deps = setup("PAID", { previews: [] });
    expect((await downloadResponse(deps, "d1")).status).toBe(404);
  });
});

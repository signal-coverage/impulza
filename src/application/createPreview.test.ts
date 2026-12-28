import { describe, expect, it } from "vitest";
import { fixedClock } from "@/src/adapters/memory/fakes";
import { createMemoryStore } from "@/src/adapters/memory/store";
import { createPreview } from "@/src/application/createPreview";
import type { SiteData } from "@/src/domain/types";
import { NotConfiguredError } from "@/src/ports/errors";

const now = new Date("2026-12-27T15:00:00Z");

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

function setup(env: { production: boolean; appUrl?: string }) {
  const store = createMemoryStore({
    businesses: [
      {
        id: "b1",
        placeId: "p1",
        state: "REPLIED",
        offer: "LANDING",
        category: "bakery",
        zone: "Palermo",
        phone: "+5491123456789",
        siteData: null,
        handoff: false,
        contactedAt: now,
        createdAt: now,
      },
    ],
  });
  return { store, clock: fixedClock(now), env };
}

describe("createPreview", () => {
  it("stores the data under a secret token that expires in 15 days", async () => {
    const deps = setup({ production: true, appUrl: "https://crm.example.com/" });
    const { token, url } = await createPreview(deps, "b1", data);

    // 32 random bytes in base64url.
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(url).toBe(`https://crm.example.com/p/${token}`);
    expect(await deps.store.getPreview(token)).toEqual({
      token,
      businessId: "b1",
      // A bakery gets the editorial design.
      data: { ...data, design: "EDITORIAL" },
      createdAt: now,
      expiresAt: new Date("2027-01-11T15:00:00Z"),
    });
  });

  it("never repeats a token", async () => {
    const deps = setup({ production: false });
    const first = await createPreview(deps, "b1", data);
    const second = await createPreview(deps, "b1", data);
    expect(first.token).not.toBe(second.token);
  });

  it("links to localhost in development without APP_URL", async () => {
    const { url, token } = await createPreview(
      setup({ production: false }),
      "b1",
      data,
    );
    expect(url).toBe(`http://localhost:3000/p/${token}`);
  });

  it("refuses to build a link in production without APP_URL", async () => {
    const deps = setup({ production: true });
    await expect(createPreview(deps, "b1", data)).rejects.toThrow(
      NotConfiguredError,
    );
    expect(await deps.store.listPreviews("b1")).toEqual([]);
  });

  it("rejects an unknown business", async () => {
    await expect(
      createPreview(setup({ production: false }), "nope", data),
    ).rejects.toThrow("nope");
  });
});

describe("the design of a preview", () => {
  const designs = async (deps: ReturnType<typeof setup>) =>
    (await deps.store.listPreviews("b1")).map((p) => p.data.design);

  it("is kept from one preview to the next, unless the owner changes it", async () => {
    const deps = setup({ production: false });
    await createPreview(deps, "b1", data);
    await createPreview(deps, "b1", data);
    await deps.store.updateBusiness("b1", { design: "BOLD" });
    await createPreview(deps, "b1", data);
    // Back to automatic: what the client saw last stays.
    await deps.store.updateBusiness("b1", { design: null });
    await createPreview(deps, "b1", data);

    expect(await designs(deps)).toEqual([
      "EDITORIAL",
      "EDITORIAL",
      "BOLD",
      "BOLD",
    ]);
  });

  it("stays classic for a client who was shown one before there was a choice", async () => {
    const deps = setup({ production: false });
    await deps.store.insertPreview({
      token: "old",
      businessId: "b1",
      data,
      createdAt: new Date("2026-12-20T15:00:00Z"),
      expiresAt: now,
    });
    await createPreview(deps, "b1", data);
    expect(await designs(deps)).toEqual([undefined, "CLASSIC"]);
  });
});

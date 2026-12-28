import { describe, expect, it, vi } from "vitest";
import { createFakePlaces } from "@/src/adapters/memory/fakes";
import type { MemoryData } from "@/src/adapters/memory/store";
import { createPlaceDirectory } from "@/src/application/placeDirectory";
import { resumeChat } from "@/src/application/resumeChat";
import {
  business,
  hoursAgo,
  inbound,
  message,
  outreach,
} from "@/src/application/testFixtures";

const replied = business("b1", { state: "REPLIED" });

function setup(data: MemoryData = {}, listed = true) {
  const deps = outreach({
    businesses: [replied],
    messages: [
      message("b1", { createdAt: hoursAgo(144) }),
      inbound("b1", hoursAgo(72)),
    ],
    ...data,
  });
  const places = createFakePlaces(
    undefined,
    listed
      ? [
          {
            placeId: "place-b1",
            name: "La  Espiga",
            phone: null,
            website: null,
            address: null,
          },
        ]
      : [],
  );
  const details = vi.spyOn(places, "details");
  return {
    ...deps,
    details,
    directory: createPlaceDirectory(places, deps.clock),
  };
}

describe("resumeChat", () => {
  it("sends the resume template with the listing's name", async () => {
    const deps = setup();
    expect((await resumeChat(deps, "b1"))?.ok).toBe(true);
    expect(deps.messenger.sent).toEqual([
      {
        to: replied.phone,
        kind: "TEMPLATE",
        template: "impulza_retomar_charla",
        params: ["La Espiga"],
      },
    ]);
  });

  it("prefers the name the client gave, without a lookup", async () => {
    const deps = setup({
      businesses: [{ ...replied, siteData: { name: "Panadería Sol" } }],
    });
    await resumeChat(deps, "b1");
    expect(deps.messenger.sent[0]).toMatchObject({
      params: ["Panadería Sol"],
    });
    expect(deps.details).not.toHaveBeenCalled();
  });

  it("sends nothing without a name", async () => {
    const deps = setup({}, false);
    expect(await resumeChat(deps, "b1")).toEqual({
      ok: false,
      reason: "NO_NAME",
    });
    expect(deps.messenger.sent).toEqual([]);
  });

  it("returns null for an unknown business", async () => {
    expect(await resumeChat(setup(), "nope")).toBeNull();
  });
});

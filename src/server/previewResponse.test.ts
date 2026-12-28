import { describe, expect, it } from "vitest";
import { fixedClock } from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import { createMemoryStore } from "@/src/adapters/memory/store";
import { previewResponse } from "@/src/server/previewResponse";

const createdAt = new Date("2026-12-27T15:00:00Z");
const expiresAt = new Date("2027-01-11T15:00:00Z");

function deps(now: Date) {
  return {
    clock: fixedClock(now),
    files: createMemoryFiles(),
    store: createMemoryStore({
      previews: [
        {
          token: "tok",
          businessId: "b1",
          data: {
            name: "La Espiga <script>alert(1)</script>",
            tagline: "",
            description: "",
            services: [],
            hours: "",
            address: "",
            whatsapp: "",
            photos: ["stored:clients/b1/a.png"],
            category: "panadería",
          },
          createdAt,
          expiresAt,
        },
      ],
    }),
  };
}

const lastMinute = new Date(expiresAt.getTime() - 60_000);

describe("previewResponse", () => {
  it("serves the proposal page, not indexable and not cached", async () => {
    const response = await previewResponse(
      deps(lastMinute),
      "tok",
      "index.html",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const page = await response.text();
    expect(page).toContain("Propuesta de Que te vean");
    expect(page).toContain('href="/p/tok/styles.css"');
    expect(page).not.toContain("<script>");
  });

  // The page carries what a client typed: it may load nothing but its own.
  it("runs no script and sends nothing anywhere", async () => {
    const response = await previewResponse(
      deps(lastMinute),
      "tok",
      "index.html",
    );
    expect(response.headers.get("content-security-policy")).toBe(
      "default-src 'none'; style-src 'self'; img-src data: https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
  });

  it("serves its stylesheet", async () => {
    const response = await previewResponse(
      deps(lastMinute),
      "tok",
      "styles.css",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/css; charset=utf-8",
    );
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await response.text()).toContain("--accent");
  });

  it.each(["index.html", "styles.css"] as const)(
    "answers 410 for %s once expired",
    async (file) => {
      const response = await previewResponse(deps(expiresAt), "tok", file);
      expect(response.status).toBe(410);
      expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      expect(await response.text()).not.toContain("La Espiga");
    },
  );

  it("answers 404 for an unknown token", async () => {
    const response = await previewResponse(
      deps(lastMinute),
      "other",
      "index.html",
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });
});

describe("previewResponse with client photos", () => {
  it("embeds the stored photo in the page", async () => {
    const context = deps(lastMinute);
    await context.files.put(
      "clients/b1/a.png",
      new Uint8Array([1, 2]),
      "image/png",
    );
    const response = await previewResponse(context, "tok", "index.html");
    expect(await response.text()).toContain('src="data:image/png;base64,AQI="');
  });
});

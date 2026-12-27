import { describe, expect, it } from "vitest";
import { createPageSpeedAuditor } from "@/src/adapters/google/pagespeed";

function fakeFetch(body: unknown, status = 200) {
  const urls: string[] = [];
  const fetchFn = (async (url: string | URL | Request) => {
    urls.push(String(url));
    return Response.json(body, { status });
  }) as typeof fetch;
  return { urls, fetchFn };
}

const report = (options: {
  performance?: number;
  finalUrl?: string;
  audits?: Record<string, { score: number | null }>;
}) => ({
  lighthouseResult: {
    finalDisplayedUrl: options.finalUrl ?? "https://site.com.ar/",
    categories: { performance: { score: options.performance ?? 0.95 } },
    audits: options.audits ?? {
      viewport: { score: 1 },
      "target-size": { score: 1 },
    },
  },
});

const auditOf = (body: unknown) =>
  createPageSpeedAuditor(undefined, fakeFetch(body).fetchFn).audit(
    "https://site.com.ar",
  );

describe("PageSpeed auditor", () => {
  it("asks for the mobile strategy with the key", async () => {
    const { urls, fetchFn } = fakeFetch(report({}));
    await createPageSpeedAuditor("key-1", fetchFn).audit(
      "https://site.com.ar/?a=1&b=2",
    );
    const url = new URL(urls[0]);
    expect(url.pathname).toBe("/pagespeedonline/v5/runPagespeed");
    expect(url.searchParams.get("url")).toBe("https://site.com.ar/?a=1&b=2");
    expect(url.searchParams.get("strategy")).toBe("mobile");
    expect(url.searchParams.get("key")).toBe("key-1");
    expect(url.searchParams.getAll("category")).toEqual([
      "performance",
      "accessibility",
      "seo",
    ]);
  });

  it("returns no findings for a clean report", async () => {
    expect(await auditOf(report({}))).toEqual({ score: 95, findings: [] });
  });

  it("reports low performance below 50 only", async () => {
    const slow = await auditOf(report({ performance: 0.31 }));
    expect(slow.score).toBe(31);
    expect(slow.findings).toEqual([
      "La página carga lento en celulares (puntaje de velocidad: 31 de 100)",
    ]);
    expect((await auditOf(report({ performance: 0.5 }))).findings).toEqual([]);
  });

  it("reports a site served without HTTPS", async () => {
    const result = await auditOf(report({ finalUrl: "http://site.com.ar/" }));
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toContain("HTTPS");
  });

  it.each(["viewport", "viewport-insight"])(
    "reports a failed %s audit",
    async (id) => {
      const result = await auditOf(report({ audits: { [id]: { score: 0 } } }));
      expect(result.findings).toEqual([
        "La página no se adapta bien a la pantalla del celular",
      ]);
    },
  );

  it.each(["tap-targets", "target-size"])(
    "reports a failed %s audit",
    async (id) => {
      const result = await auditOf(report({ audits: { [id]: { score: 0 } } }));
      expect(result.findings).toEqual([
        "Los botones y enlaces son difíciles de tocar en el celular",
      ]);
    },
  );

  it("ignores audits that did not apply", async () => {
    const result = await auditOf(
      report({ audits: { "target-size": { score: null } } }),
    );
    expect(result.findings).toEqual([]);
  });

  it("returns at most three findings", async () => {
    const result = await auditOf(
      report({
        performance: 0.1,
        finalUrl: "http://site.com.ar/",
        audits: { viewport: { score: 0 }, "tap-targets": { score: 0 } },
      }),
    );
    expect(result.findings).toHaveLength(3);
  });

  it("throws on a non-200 response", async () => {
    const { fetchFn } = fakeFetch({}, 429);
    await expect(
      createPageSpeedAuditor(undefined, fetchFn).audit("https://x.com"),
    ).rejects.toThrow("429");
  });

  it("throws when the report has no performance score", async () => {
    await expect(auditOf({ lighthouseResult: {} })).rejects.toThrow("score");
  });
});

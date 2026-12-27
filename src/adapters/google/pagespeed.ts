import type { SiteAuditor } from "@/src/ports/auditor";

const ENDPOINT =
  "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
// A Lighthouse run on a slow site takes tens of seconds.
const TIMEOUT_MS = 60_000;
const MIN_PERFORMANCE = 50;
const MAX_FINDINGS = 3;

interface LighthouseResult {
  finalDisplayedUrl?: string;
  finalUrl?: string;
  categories?: { performance?: { score?: number | null } };
  audits?: Record<string, { score?: number | null }>;
}

/** Audit ids changed between Lighthouse versions, so each check lists both. */
const VIEWPORT_AUDITS = ["viewport", "viewport-insight"];
const TAP_TARGET_AUDITS = ["tap-targets", "target-size"];

function failed(result: LighthouseResult, ids: string[]): boolean {
  return ids.some((id) => {
    const score = result.audits?.[id]?.score;
    // null means the audit did not apply.
    return typeof score === "number" && score < 0.9;
  });
}

function findingsFor(result: LighthouseResult, score: number, url: string) {
  const finalUrl = result.finalDisplayedUrl ?? result.finalUrl ?? url;
  const checks: Array<[boolean, string]> = [
    [
      finalUrl.startsWith("http://"),
      "El sitio no usa una conexión segura (HTTPS) y el navegador puede advertirlo a quienes entran",
    ],
    [
      failed(result, VIEWPORT_AUDITS),
      "La página no se adapta bien a la pantalla del celular",
    ],
    [
      score < MIN_PERFORMANCE,
      `La página carga lento en celulares (puntaje de velocidad: ${score} de 100)`,
    ],
    [
      failed(result, TAP_TARGET_AUDITS),
      "Los botones y enlaces son difíciles de tocar en el celular",
    ],
  ];
  return checks
    .filter(([applies]) => applies)
    .map(([, finding]) => finding)
    .slice(0, MAX_FINDINGS);
}

export function createPageSpeedAuditor(
  apiKey: string | undefined,
  fetchFn: typeof fetch = fetch,
): SiteAuditor {
  return {
    async audit(url) {
      const query = new URLSearchParams({ url, strategy: "mobile" });
      for (const category of ["performance", "accessibility", "seo"]) {
        query.append("category", category);
      }
      if (apiKey) query.set("key", apiKey);

      const response = await fetchFn(`${ENDPOINT}?${query}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`PageSpeed audit failed: ${response.status}`);
      }
      const data: { lighthouseResult?: LighthouseResult } =
        await response.json();
      const result = data.lighthouseResult ?? {};
      const performance = result.categories?.performance?.score;
      if (typeof performance !== "number") {
        throw new Error("PageSpeed report has no performance score");
      }
      const score = Math.round(performance * 100);
      return { score, findings: findingsFor(result, score, url) };
    },
  };
}

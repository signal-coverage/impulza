/** Public responses of a preview link. */
import { inlinePhotos } from "@/src/application/clientPhotos";
import { renderSite } from "@/src/render/renderSite";
import type { Clock } from "@/src/ports/clock";
import type { FileStorage } from "@/src/ports/files";
import type { Store } from "@/src/ports/store";

const TYPES = {
  "index.html": "text/html; charset=utf-8",
  "styles.css": "text/css; charset=utf-8",
};

/** The page carries what a client typed: it may load nothing but its own. */
const POLICY = [
  "default-src 'none'",
  "style-src 'self'",
  "img-src data: https:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const respond = (body: string, status: number, contentType: string) =>
  new Response(body, {
    status,
    headers: {
      "Content-Type": contentType,
      "Content-Security-Policy": POLICY,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });

const plain = (body: string, status: number) =>
  respond(body, status, "text/plain; charset=utf-8");

export async function previewResponse(
  deps: { store: Store; clock: Clock; files: FileStorage },
  token: string,
  file: keyof typeof TYPES,
): Promise<Response> {
  const preview = await deps.store.getPreview(token);
  if (!preview) return plain("No encontramos esta página.", 404);
  if (deps.clock.now() >= preview.expiresAt) {
    return plain("Este enlace venció.", 410);
  }

  const data =
    file === "index.html"
      ? await inlinePhotos(deps.files, preview.data)
      : preview.data;
  const files = await renderSite(data, {
    proposalBanner: true,
    inlineImages: true,
    assetBase: `/p/${preview.token}/`,
  });
  const content = files.find((candidate) => candidate.path === file)!.content;
  return respond(content as string, 200, TYPES[file]);
}

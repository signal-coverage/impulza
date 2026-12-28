import { createElement } from "react";
import { prerender } from "react-dom/static";
import { DESIGN_IDS, type DesignId } from "@/src/domain/design";
import { normalizeArPhone } from "@/src/domain/phone";
import type { SiteData } from "@/src/domain/types";
import { BoldPage } from "@/src/render/bold";
import { EditorialPage } from "@/src/render/editorial";
import { stylesFor } from "@/src/render/styles";
import { Page } from "@/src/render/template";

export interface SiteFile {
  path: string;
  content: Uint8Array | string;
}

export interface RenderOptions {
  proposalBanner?: boolean;
  /** Prefix of the stylesheet and image URLs; relative when empty. */
  assetBase?: string;
  /** Keep embedded photos in the page instead of writing image files. */
  inlineImages?: boolean;
}

const PAGES: Record<DesignId, typeof Page> = {
  CLASSIC: Page,
  EDITORIAL: EditorialPage,
  BOLD: BoldPage,
};

// SVG is left out on purpose: it can carry scripts.
const EMBEDDED_IMAGE = /^data:image\/(png|jpeg|webp);base64,([a-z0-9+/=]+)$/i;
const WEB_URL = /^https?:\/\//i;

function preparePhotos(
  photos: string[],
  assetBase: string,
  inline: boolean,
): { urls: string[]; files: SiteFile[] } {
  const urls: string[] = [];
  const files: SiteFile[] = [];
  for (const photo of photos) {
    const embedded = EMBEDDED_IMAGE.exec(photo);
    if (WEB_URL.test(photo) || (embedded && inline)) {
      urls.push(photo);
    } else if (embedded) {
      const [, type, base64] = embedded;
      const extension = type.toLowerCase().replace("jpeg", "jpg");
      const path = `images/photo-${files.length + 1}.${extension}`;
      files.push({
        path,
        content: new Uint8Array(Buffer.from(base64, "base64")),
      });
      urls.push(`${assetBase}${path}`);
    }
    // Anything else (javascript:, relative paths) is dropped.
  }
  return { urls, files };
}

function whatsappUrl(number: string): string | null {
  const digits =
    normalizeArPhone(number)?.slice(1) ?? number.replace(/\D/g, "");
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

/** A static site: index.html, styles.css and the embedded images. */
export async function renderSite(
  data: SiteData,
  opts: RenderOptions = {},
): Promise<SiteFile[]> {
  const { proposalBanner = false, assetBase = "", inlineImages = false } = opts;
  const photos = preparePhotos(data.photos, assetBase, inlineImages);
  // Only the data says the design, and without one it is the classic: what a
  // client was shown does not change with the code that picks for new ones.
  const design = DESIGN_IDS.find((id) => id === data.design) ?? "CLASSIC";
  const { prelude } = await prerender(
    createElement(PAGES[design], {
      data,
      photos: photos.urls,
      whatsappUrl: whatsappUrl(data.whatsapp),
      stylesheetUrl: `${assetBase}styles.css`,
      proposalBanner,
    }),
  );
  const markup = await new Response(prelude).text();
  return [
    // prerender already starts a document with its doctype.
    { path: "index.html", content: markup },
    { path: "styles.css", content: stylesFor(data.category, design) },
    ...photos.files,
  ];
}

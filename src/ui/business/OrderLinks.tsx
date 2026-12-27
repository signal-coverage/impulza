import type { Outputs } from "@/src/ui/trpc";

type Detail = Outputs["business"]["get"];

const link = "underline";

/** What this business was sent: preview, payment and download links. */
export function OrderLinks({ detail }: { detail: Detail }) {
  const { previewPath, downloadPath, order } = detail;
  const paymentUrl = order?.status === "PENDING" ? order.paymentUrl : null;
  if (!previewPath && !paymentUrl && !downloadPath) return null;
  return (
    <ul className="flex flex-wrap gap-4 border-t border-line pt-4 text-sm">
      {previewPath && (
        <li>
          <a href={previewPath} target="_blank" rel="noopener" className={link}>
            Open preview
          </a>
        </li>
      )}
      {paymentUrl && (
        <li>
          <a
            href={paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={link}
          >
            Payment link
          </a>
        </li>
      )}
      {downloadPath && (
        <li>
          <a href={downloadPath} className={link}>
            Download ZIP
          </a>
        </li>
      )}
    </ul>
  );
}

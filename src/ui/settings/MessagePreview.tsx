import { renderTemplate } from "@/src/domain/messages";
import { trimmedContent, type TemplateContent } from "@/src/domain/template";

/** The message as a business gets it, with the example in place of {{1}}. */
export function MessagePreview({ content }: { content: TemplateContent }) {
  const { header, body, footer, example } = trimmedContent(content);
  return (
    <div className="grid content-start gap-2 rounded-xl bg-paper p-4 h-full">
      <p className="text-xs text-soft">Preview</p>
      <div
        lang="es"
        className="grid gap-2 rounded-xl rounded-tl-sm bg-white px-3 py-2 text-sm shadow-[0_8px_20px_-14px_rgb(0_0_0/0.4)] wrap-anywhere whitespace-pre-wrap"
      >
        {header && <p className="font-semibold">{header}</p>}
        <p>
          {body ? renderTemplate(body, example || "{{1}}") : "Your message"}
        </p>
        {footer && <p className="text-xs text-soft">{footer}</p>}
      </div>
    </div>
  );
}

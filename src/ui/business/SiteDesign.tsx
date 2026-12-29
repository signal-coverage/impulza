import { Spinner } from "@heroui/react";
import { DESIGN_IDS, DESIGN_LABELS, type DesignId } from "@/src/domain/design";

/** The owner's override of the look of this business's website. */
export function SiteDesign({
  design,
  saving,
  onChoose,
}: {
  design: {
    chosen: DesignId | null;
    automatic: DesignId;
    sent: DesignId | null;
  };
  saving: boolean;
  onChoose: (design: DesignId | null) => void;
}) {
  return (
    <div className="mt-4 grid gap-1">
      <label className="grid gap-1 text-xs text-soft">
        <span className="flex items-center gap-2">
          Website design
          {saving && <Spinner size="sm" color="current" />}
        </span>
        <select
          value={design.chosen ?? ""}
          disabled={saving}
          onChange={(event) =>
            onChoose(DESIGN_IDS.find((id) => id === event.target.value) ?? null)
          }
          className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
        >
          <option value="">
            Automatic ({DESIGN_LABELS[design.automatic]})
          </option>
          {DESIGN_IDS.map((id) => (
            <option key={id} value={id}>
              {DESIGN_LABELS[id]}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-soft">
        {design.sent && `Latest link: ${DESIGN_LABELS[design.sent]}. `}A change
        applies to the next preview. Links already sent keep their design.
      </p>
    </div>
  );
}

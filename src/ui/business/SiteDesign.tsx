import { DESIGN_IDS, DESIGN_LABELS, type DesignId } from "@/src/domain/design";
import { SelectField } from "@/src/ui/SelectField";

const AUTOMATIC = "AUTOMATIC";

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
      <SelectField
        label="Website design"
        saving={saving}
        value={design.chosen ?? AUTOMATIC}
        options={[
          [AUTOMATIC, `Automatic (${DESIGN_LABELS[design.automatic]})`],
          ...DESIGN_IDS.map((id): [string, string] => [id, DESIGN_LABELS[id]]),
        ]}
        isDisabled={saving}
        onChange={(next) =>
          onChoose(DESIGN_IDS.find((id) => id === next) ?? null)
        }
      />
      <p className="text-xs text-soft">
        {design.sent && `Latest link: ${DESIGN_LABELS[design.sent]}. `}A change
        applies to the next preview. Links already sent keep their design.
      </p>
    </div>
  );
}

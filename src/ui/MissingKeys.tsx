import Link from "next/link";
import {
  missingText,
  setByDeployment,
  type Capability,
} from "@/src/domain/capability";

/**
 * Why the controls next to it are off, and where to fix that, when the user can.
 */
export function MissingKeys({
  capability,
  names,
}: {
  capability: Capability;
  names: string[];
}) {
  if (names.length === 0) return null;
  return (
    <p className="basis-full text-xs font-medium wrap-anywhere">
      {missingText(capability, names)}
      {setByDeployment(names).length === 0 && (
        <>
          {" "}
          in{" "}
          <Link href="/settings/services" className="underline">
            Settings &gt; Services
          </Link>
        </>
      )}
      .
    </p>
  );
}

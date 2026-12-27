import type { BusinessState } from "@/src/domain/types";

const CLOSED: BusinessState[] = ["LOST", "OPTED_OUT", "UNREACHABLE"];

/**
 * Whether a handed-off chat still needs the owner. A paid site that was not
 * delivered always does, whatever the state.
 */
export function waitsForOwner(
  business: { handoff: boolean; state: BusinessState },
  owesDelivery: boolean,
): boolean {
  return (
    business.handoff && (owesDelivery || !CLOSED.includes(business.state))
  );
}

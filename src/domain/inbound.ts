/**
 * A client who wrote first: no search found them, so there is no Google Places
 * listing behind them, and their number stands in for its id.
 */
const PREFIX = "whatsapp:";

/** Until the client says what they do and where. */
export const UNKNOWN_CATEGORY = "Unknown";
export const UNKNOWN_ZONE = "Unknown";

export const inboundPlaceId = (phone: string) => `${PREFIX}${phone}`;

/** In place of it once the business is removed: the number must not stay. */
export const removedPlaceId = (businessId: string) =>
  `${PREFIX}removed:${businessId}`;

export const isInbound = ({ placeId }: { placeId: string }) =>
  placeId.startsWith(PREFIX);

export const isInboundPlaceId = (placeId: string) => placeId.startsWith(PREFIX);

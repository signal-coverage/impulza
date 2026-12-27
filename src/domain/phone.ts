/** Drops the "15" mobile prefix that follows the area code in local notation. */
function removeMobilePrefix(digits: string): string {
  const areaLengths = digits.startsWith("11") ? [2] : [3, 4];
  for (const length of areaLengths) {
    if (digits.slice(length, length + 2) === "15") {
      return digits.slice(0, length) + digits.slice(length + 2);
    }
  }
  return digits;
}

/** Argentine phone number to the E.164 mobile format WhatsApp expects. */
export function normalizeArPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");

  // An explicit international number from another country is not Argentine.
  if (raw.trim().startsWith("+") && !digits.startsWith("54")) return null;

  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("54")) digits = digits.slice(2);
  if (digits.startsWith("9")) digits = digits.slice(1);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 12) digits = removeMobilePrefix(digits);

  // Geographic area codes start with 11, 2 or 3; this excludes 0800 and 0810.
  if (digits.length !== 10 || !/^(11|2|3)/.test(digits)) return null;

  return `+549${digits}`;
}

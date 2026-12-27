export const TIME_ZONE = "America/Argentina/Buenos_Aires";

const dateKeyFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Calendar date in Argentina as YYYY-MM-DD. */
export function argentinaDateKey(date: Date): string {
  return dateKeyFormat.format(date);
}

export function startOfArgentinaDay(now: Date): Date {
  // Argentina has had no daylight saving since 2009: the offset is fixed.
  return new Date(`${argentinaDateKey(now)}T00:00:00-03:00`);
}

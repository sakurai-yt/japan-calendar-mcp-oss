// Integer UTC days represent JST civil date labels, independent of the host timezone.
const millisecondsPerDay = 86_400_000;

export function parseDay(date: string) {
  return Date.parse(date) / millisecondsPerDay;
}

// Months are 1-based. Overflow is intentional for month ends and leap anniversaries.
export function civilDay(year: number, month: number, day: number) {
  const date = new Date(0);
  return date.setUTCFullYear(year, month - 1, day) / millisecondsPerDay;
}

export function utcDate(day: number) {
  return new Date(day * millisecondsPerDay);
}

export function dateLabel(day: number) {
  return utcDate(day).toISOString().slice(0, 10);
}

export function weekday(day: number) {
  return utcDate(day).getUTCDay() || 7;
}

export function tenYearsFrom(day: number, direction: number) {
  const date = utcDate(day);
  return civilDay(date.getUTCFullYear() + 10 * direction, date.getUTCMonth() + 1, date.getUTCDate());
}

export function yearsBetween(first: number, last: number) {
  const start = utcDate(Math.min(first, last)).getUTCFullYear();
  const end = utcDate(Math.max(first, last)).getUTCFullYear();
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

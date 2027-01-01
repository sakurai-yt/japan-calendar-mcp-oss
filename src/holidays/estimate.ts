import type { HolidayKind } from "./names.js";

type NamedDay = { label: string; kind: HolidayKind };

// NAOJ FAQ 3-1, table 1 (JST). Values follow the data version in index.ts.
const equinoxes = new Map<number, readonly [number, number]>([
  [2028, [20, 22]], [2029, [20, 23]], [2030, [20, 23]],
  [2031, [21, 23]], [2032, [20, 22]],
]);

function dayInMonth(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

function offset(date: string, days: number) {
  const shifted = new Date(date);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function nthMonday(year: number, month: number, nth: number) {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return dayInMonth(year, month, 1 + (8 - firstWeekday) % 7 + 7 * (nth - 1));
}

// Article 3 uses the original national holidays as anchors for both rules.
export function deriveHolidays(national: ReadonlyMap<string, string>) {
  const days = new Map<string, NamedDay>();
  for (const [date, label] of national) days.set(date, { label, kind: "national" });
  for (const date of national.keys()) {
    const next = offset(date, 1);
    if (!national.has(next) && national.has(offset(date, 2))) {
      days.set(next, { label: "休日", kind: "citizens" });
    }
  }
  for (const date of national.keys()) {
    if (new Date(date).getUTCDay() !== 0) continue;
    let next = offset(date, 1);
    while (national.has(next)) next = offset(next, 1);
    days.set(next, { label: "休日", kind: "substitute" });
  }
  return days;
}

export function estimatedYear(year: number) {
  const equinox = equinoxes.get(year);
  if (!equinox) return null;
  const [spring, autumn] = equinox;
  // Dec 30/31 have no national holiday under the current law. Include the
  // following Jan 1 so derivation examines both sides of the year boundary.
  const national = new Map<string, string>([
    [dayInMonth(year, 1, 1), "元日"], [nthMonday(year, 1, 2), "成人の日"],
    [dayInMonth(year, 2, 11), "建国記念の日"], [dayInMonth(year, 2, 23), "天皇誕生日"],
    [dayInMonth(year, 3, spring), "春分の日"], [dayInMonth(year, 4, 29), "昭和の日"],
    [dayInMonth(year, 5, 3), "憲法記念日"], [dayInMonth(year, 5, 4), "みどりの日"],
    [dayInMonth(year, 5, 5), "こどもの日"], [nthMonday(year, 7, 3), "海の日"],
    [dayInMonth(year, 8, 11), "山の日"], [nthMonday(year, 9, 3), "敬老の日"],
    [dayInMonth(year, 9, autumn), "秋分の日"], [nthMonday(year, 10, 2), "スポーツの日"],
    [dayInMonth(year, 11, 3), "文化の日"], [dayInMonth(year, 11, 23), "勤労感謝の日"],
    [dayInMonth(year + 1, 1, 1), "元日"],
  ]);
  return [...deriveHolidays(national)].filter(([date]) => date.startsWith(year + "-"))
    .sort(([a], [b]) => a.localeCompare(b));
}

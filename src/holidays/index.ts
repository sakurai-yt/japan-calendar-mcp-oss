import { currentRelease } from "./release.js";
import official from "./official.json" with { type: "json" };
import { estimatedYear } from "./estimate.js";
import { holidayName, type HolidayKind, type Locale } from "./names.js";

const csv = "https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv";
const forecastSources = [
  "https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html",
  "https://www.nao.ac.jp/faq/a0301.html",
];

export const holidayMetadata = {
  get data_version() {
    const r = currentRelease();
    return r.through === 2027 ? "2026-12-22.1" : r.asOf + "." + r.sha.slice(0, 16);
  },
  get as_of() { return currentRelease().asOf; },
  get officialYears() { return [1955, currentRelease().through] as const; },
  get estimatedYears() { return [currentRelease().through + 1, 2032] as const; },
  businessModelBaselineYears: [2000, 2027],
} as const;

function entry(date: string, label: string, kind: HolidayKind, locale: Locale) {
  return { date, weekday: new Date(date).getUTCDay() || 7, name: holidayName(date, label, kind, locale), kind };
}

// A null result distinguishes an unavailable year from one with zero holidays.
export function holidaysForYear(year: number, { locale = "ja", allow_estimated = false }:
  { locale?: Locale; allow_estimated?: boolean } = {}) {
  const { as_of, data_version, officialYears, estimatedYears } = holidayMetadata;
  if (!Number.isInteger(year)) throw new RangeError("Expected an integer year");
  if (year >= officialYears[0] && year <= officialYears[1]) {
    const records: [string, string[]][] = year === 2028
      ? currentRelease().rows.map(([date, ...rest]) => [date!, rest])
      : Object.entries(official);
    const result = records
      .filter(([date]) => date.startsWith(year + "-"))
      .map(([date, [label, kind]]) => {
        if (!label || (kind !== "national" && kind !== "substitute" && kind !== "citizens" && kind !== "special")) {
          throw new Error(`Invalid official record for ${date}`);
        }
        return entry(date, label, kind, locale);
      });
    return { as_of, data_version, data_status: "official" as const, complete: true, sources: [csv], warnings: [], result };
  }
  const forecast = allow_estimated === true && year >= estimatedYears[0] && year <= estimatedYears[1]
    ? estimatedYear(year) : null;
  if (forecast) {
    const warning = locale === "ja" ? "予測値です。法改正や臨時休日により変わる可能性があります。"
      : "Estimated dates may change due to legislation or one-off holidays.";
    return { as_of, data_version, data_status: "estimated" as const, complete: true, sources: [...forecastSources],
      warnings: [warning], result: forecast.map(([date, { label, kind }]) => entry(date, label, kind, locale)) };
  }
  return { as_of, data_version, data_status: "unavailable" as const, complete: false, sources: [csv],
    warnings: [locale === "ja" ? "指定年の祝日データを利用できません。" : "Holiday data is unavailable for this year."],
    result: null };
}

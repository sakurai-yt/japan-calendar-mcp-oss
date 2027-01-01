import { holidayMetadata, holidaysForYear } from "../holidays/index.js";
import type { HolidayKind } from "../holidays/names.js";
import { dateLabel, parseDay, utcDate } from "./dates.js";
import { CalendarError, type CalendarOptions } from "./inputs.js";

const labels = {
  weekend: ["休業曜日", "Non-working day of the week"],
  bank_holiday: ["銀行の年末年始休業", "Bank year-end holiday"],
  government_holiday: ["行政機関の年末年始休業", "Government year-end holiday"],
  additional_holiday: ["追加休業日", "Additional holiday"],
  holiday_range: ["指定休業期間", "Holiday range"],
  additional_business_day: ["追加営業日", "Additional business day"],
} as const;
type RuleCode = keyof typeof labels;
type Reason = { code: RuleCode | HolidayKind; label: string };
type Holiday = NonNullable<ReturnType<typeof holidaysForYear>["result"]>[number];
type YearData = {
  data_status: "official" | "estimated";
  sources: string[];
  warnings: string[];
  holidays: Map<string, Holiday>;
};
export type DataStatus = YearData["data_status"] | "mixed" | "unavailable";

function compileRules({ custom_rules: rules, calendar_type, locale }: CalendarOptions) {
  if (calendar_type !== "custom") {
    for (const field of ["weekend_days", "exclude_national_holidays"] as const) {
      if (rules?.[field] !== undefined) throw new CalendarError("INVALID_ARGUMENT", "custom_rules." + field, locale);
    }
  }
  const business = new Set((rules?.additional_business_days ?? []).map(parseDay));
  const holidays = new Set((rules?.additional_holidays ?? []).map(parseDay));
  const ranges = new Set<number>();
  let size = business.size + holidays.size;
  const checkSize = () => {
    if (size > 500) throw new CalendarError("OUT_OF_RANGE", "custom_rules", locale);
  };
  checkSize();
  function checkConflict(day: number) {
    if (business.has(day)) throw new CalendarError("INVALID_ARGUMENT", "custom_rules.additional_business_days", locale);
  }
  for (const day of holidays) checkConflict(day);
  for (const range of rules?.holiday_ranges ?? []) {
    const start = parseDay(range.start);
    const end = parseDay(range.end);
    if (start > end) throw new CalendarError("INVALID_ARGUMENT", "custom_rules.holiday_ranges", locale);
    for (let day = start; day <= end; day++) {
      checkConflict(day);
      if (!holidays.has(day) && !ranges.has(day)) size++;
      checkSize();
      ranges.add(day);
    }
  }
  return {
    business, holidays, ranges,
    weekend: new Set(rules?.weekend_days ?? [6, 7]),
    excludeHolidays: rules?.exclude_national_holidays ?? true,
  };
}

// Each calculation indexes at most one copy of each year's localized M2 data.
export class BusinessCalendar {
  private readonly years = new Map<number, YearData>();
  private readonly rules;
  constructor(private readonly options: CalendarOptions) {
    this.rules = compileRules(options);
  }

  year(year: number, field: string): YearData {
    const cached = this.years.get(year);
    if (cached) return cached;
    const { businessModelBaselineYears: [first, last], officialYears, estimatedYears } = holidayMetadata;
    if (year < first || year > estimatedYears[1] || (year > last && year <= officialYears[1])) {
      throw new CalendarError("OUT_OF_RANGE", field, this.options.locale);
    }
    const data = holidaysForYear(year, this.options);
    if (!data.result) throw new CalendarError("DATA_UNAVAILABLE", field, this.options.locale);
    const indexed = {
      data_status: data.data_status, sources: data.sources, warnings: data.warnings,
      holidays: new Map(data.result.map(holiday => [holiday.date, holiday])),
    };
    this.years.set(year, indexed);
    return indexed;
  }

  inspect(day: number, field: string) {
    const d = utcDate(day);
    const data = this.year(d.getUTCFullYear(), field);
    const date = dateLabel(day);
    const weekday = d.getUTCDay() || 7;
    const reasons: Reason[] = [];
    const { calendar_type, locale } = this.options;
    const add = (code: RuleCode) => reasons.push({ code, label: labels[code][locale === "ja" ? 0 : 1] });
    if (this.rules.weekend.has(weekday)) add("weekend");
    const holiday = data.holidays.get(date);
    if (holiday && this.rules.excludeHolidays) reasons.push({ code: holiday.kind, label: holiday.name });
    if (calendar_type === "bank" || calendar_type === "government") {
      const decemberStart = calendar_type === "bank" ? 31 : 29;
      if ((d.getUTCMonth() === 11 && d.getUTCDate() >= decemberStart) ||
          (d.getUTCMonth() === 0 && d.getUTCDate() <= 3)) {
        add(calendar_type === "bank" ? "bank_holiday" : "government_holiday");
      }
    }
    if (this.rules.holidays.has(day)) add("additional_holiday");
    if (this.rules.ranges.has(day)) add("holiday_range");
    const reopened = this.rules.business.has(day);
    if (reopened) add("additional_business_day");
    return { date, weekday, is_business_day: reopened || reasons.length === 0, reasons };
  }

  response<T>(result: T, years: Iterable<number>, missing_months: string[] = [], warnings: string[] = []) {
    // Only completed results contribute provenance. A payment whose search failed
    // after visiting an official day does not make a missing payment official.
    const statuses = new Set<YearData["data_status"]>();
    const sources = new Set<string>();
    const notes = new Set(warnings);
    for (const year of new Set(years)) {
      const data = this.year(year, "year");
      statuses.add(data.data_status);
      for (const source of data.sources) sources.add(source);
      for (const warning of data.warnings) notes.add(warning);
    }
    const { calendar_type, custom_rules, locale } = this.options;
    if (calendar_type === "bank") sources.add("https://laws.e-gov.go.jp/law/357CO0000000040");
    if (calendar_type === "government") sources.add("https://laws.e-gov.go.jp/law/363AC0000000091");
    if (missing_months.length) notes.add(locale === "ja" ? "取得できない月があります。" : "Some months are unavailable.");
    const data_status: DataStatus = statuses.size === 2 ? "mixed" : statuses.values().next().value ?? "unavailable";
    return {
      data_status, complete: missing_months.length === 0, missing_months,
      data_version: holidayMetadata.data_version, as_of: holidayMetadata.as_of,
      sources: [...sources], warnings: [...notes], calendar_type,
      custom_rules_applied: custom_rules !== undefined && Object.keys(custom_rules).length > 0,
      result,
    };
  }
}

export function missingCalendarData(error: unknown) {
  return error instanceof CalendarError && (error.code === "OUT_OF_RANGE" || error.code === "DATA_UNAVAILABLE");
}

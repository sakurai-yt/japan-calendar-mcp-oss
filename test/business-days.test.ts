import { describe, expect, it } from "vitest";
import { addBusinessDays, countBusinessDays, isBusinessDay } from "../src/index.js";

const allOpen = {
  calendar_type: "custom" as const, custom_rules: { weekend_days: [], exclude_national_holidays: false },
};
const allClosed = { calendar_type: "custom" as const, custom_rules: { weekend_days: [1, 2, 3, 4, 5, 6, 7] } };

describe("business-day models", () => {
  it.each([
    ["2026-05-06", 3, "substitute", "振替休日"], ["2026-09-22", 2, "citizens", "国民の休日"],
  ] as const)("keeps the M2 holiday kind on %s", (date, weekday, code, label) => {
    expect(isBusinessDay({ date }).result).toEqual({ date, weekday, is_business_day: false, reasons: [{ code, label }] });
  });

  it.each([
    ["2026-08-14", true, true, true], ["2026-12-28", true, true, true],
    ["2026-12-29", true, true, false], ["2026-12-30", true, true, false],
    ["2026-12-31", true, false, false], ["2027-01-01", false, false, false],
    ["2027-01-04", true, true, true], ["2028-01-03", true, false, false],
  ] as const)("checks all three standard schedules on %s", (date, standard, bank, government) => {
    const actual = (["standard", "bank", "government"] as const).map(calendar_type =>
      isBusinessDay({ date, calendar_type, allow_estimated: true }).result.is_business_day);
    expect(actual).toEqual([standard, bank, government]);
  });

  it("can change the weekend and holiday policies independently", () => {
    const options = { calendar_type: "custom" as const, custom_rules: { weekend_days: [2] } };
    expect(isBusinessDay({ date: "2026-05-06", ...options }).result.is_business_day).toBe(false);
    expect(isBusinessDay({ date: "2026-05-09", ...options }).result.is_business_day).toBe(true);
    expect(isBusinessDay({ date: "2026-05-12", ...options }).result.is_business_day).toBe(false);
    expect(isBusinessDay({ date: "2026-05-06", calendar_type: "custom",
      custom_rules: { exclude_national_holidays: false } }).result.is_business_day).toBe(true);
    expect(isBusinessDay({ date: "2026-05-09", calendar_type: "custom" }).result.is_business_day).toBe(false);
  });

  it.each(["standard", "bank", "government", "custom"] as const)("reopens a base holiday on %s", calendar_type => {
    const date = "2027-01-01";
    const args = { calendar_type, custom_rules: { additional_business_days: [date] } };
    const day = isBusinessDay({ date, ...args });
    expect(day.custom_rules_applied).toBe(true);
    expect(day.result.is_business_day).toBe(true);
    expect(day.result.reasons.map(r => r.code)).toContain("additional_business_day");
    expect(countBusinessDays({ start_date: date, end_date: date, ...args }).result)
      .toMatchObject({ business_days: 1, closed_days: 0, reason_counts: {} });
  });

  it("counts each closed day once and every distinct reason on it", () => {
    const date = "2023-01-01"; // Sunday, New Year's Day and the bank closure.
    const rules = { additional_holidays: [date, date], holiday_ranges: [{ start: date, end: date }] };
    const day = isBusinessDay({ date, calendar_type: "bank", custom_rules: rules, locale: "en" });
    expect(day.result.reasons).toContainEqual({ code: "national", label: "New Year's Day" });
    expect(countBusinessDays({ start_date: date, end_date: date, calendar_type: "bank", custom_rules: rules }).result)
      .toMatchObject({ calendar_days: 1, business_days: 0, closed_days: 1, business_ratio: 0,
        reason_counts: { weekend: 1, national: 1, bank_holiday: 1, additional_holiday: 1, holiday_range: 1 } });
  });

  it("rejects conflicting dates including either inclusive range endpoint", () => {
    const start = "2026-03-25", end = "2026-03-27";
    for (const date of [start, "2026-03-26", end]) {
      for (const closures of [{ additional_holidays: [date] }, { holiday_ranges: [{ start, end }] }]) {
        expect(() => isBusinessDay({ date, custom_rules: { ...closures, additional_business_days: [date] } }))
          .toThrowError(expect.objectContaining({ code: "INVALID_ARGUMENT", field: "custom_rules.additional_business_days" }));
      }
    }
  });

  it("limits the union of expanded additions to 500 distinct days", () => {
    const start = "2026-01-01", end = "2027-05-15"; // 500 inclusive.
    const rules = { holiday_ranges: [{ start, end }, { start, end }], additional_holidays: [end] };
    expect(isBusinessDay({ date: end, custom_rules: rules }).result.reasons.map(r => r.code)).toContain("holiday_range");
    for (const additions of [{ additional_business_days: ["2027-05-16"] }, { additional_holidays: ["2027-05-16"] },
      { holiday_ranges: [{ start, end: "2027-05-16" }] }]) {
      expect(() => isBusinessDay({ date: end, custom_rules: { ...rules, ...additions } }))
        .toThrowError(expect.objectContaining({ code: "OUT_OF_RANGE", field: "custom_rules" }));
    }
  });

  it.each([
    { custom_rules: { weekend_days: [] } }, { calendar_type: "bank", custom_rules: { exclude_national_holidays: false } },
    { calendar_type: "custom", custom_rules: { weekend_days: [0] } },
    { custom_rules: { holiday_ranges: [{ start: "2027-01-02", end: "2027-01-01" }] } },
    { custom_rules: { additional_holidays: ["2027-02-29"] } },
  ] as const)("rejects invalid custom rules %j", args => {
    expect(() => isBusinessDay({ date: "2026-01-01", ...args } as Parameters<typeof isBusinessDay>[0]))
      .toThrowError(expect.objectContaining({ code: "INVALID_ARGUMENT" }));
  });

  it.each(["2026-02-29", "2026-04-31", "2026-00-01", "2026-1-01", "2026-05-06T00:00:00+09:00"])(
    "rejects the date label %s", date => {
      expect(() => isBusinessDay({ date, locale: "en" })).toThrowError(expect.objectContaining({
        isError: true, code: "INVALID_ARGUMENT", field: "date", message: "Invalid argument.",
      }));
    });
  it("serializes an error with only its public fields", () => {
    let error: unknown;
    try {
      isBusinessDay({ date: "invalid date input" });
    } catch (caught) {
      error = caught;
    }
    expect(JSON.parse(JSON.stringify(error))).toEqual({
      isError: true, code: "INVALID_ARGUMENT", field: "date", message: "入力値が正しくありません。",
    });
  });
});

describe("business-day arithmetic and coverage", () => {
  it.each([
    ["2026-12-22", 15, false, "2027-01-15"], ["2027-01-15", -15, false, "2026-12-22"],
    ["2027-01-04", -1, true, "2027-01-04"], ["2027-01-04", -1, false, "2026-12-30"],
    ["2026-12-31", 0, false, "2026-12-31"], ["2026-12-31", 0, true, "2026-12-31"],
    ["2026-12-31", 1, true, "2027-01-04"], ["2026-12-31", -1, true, "2026-12-30"],
    ["2026-12-30", 1, true, "2026-12-30"],
  ] as const)("shifts %s by %i (include_start=%s)", (start_date, days, include_start, date) => {
    expect(addBusinessDays({ start_date, days, include_start, calendar_type: "bank" }).result).toMatchObject({ date, days });
  });

  it.each([[3650, "2012-02-29", "2022-02-26"], [-3650, "2022-02-28", "2012-03-02"]] as const)(
    "allows the limit of %i business days", (days, start_date, date) => {
      expect(addBusinessDays({ ...allOpen, days, start_date }).result.date).toBe(date);
    });

  it.each([-3651, 3651])("rejects %i before searching", days => {
    expect(() => addBusinessDays({ start_date: "2016-01-04", days })).toThrowError(expect.objectContaining({ code: "OUT_OF_RANGE", field: "days" }));
  });
  it.each([-1, 1])("ends an all-closed search in direction %i", days => {
    expect(() => addBusinessDays({ start_date: "2016-03-01", days, ...allClosed })).toThrowError(expect.objectContaining({ code: "SEARCH_LIMIT" }));
  });
  it.each([[1, "2026-03-01"], [-1, "2006-03-01"]] as const)("can reach the tenth anniversary in direction %i", (days, date) => {
    const args = { ...allClosed, custom_rules: { ...allClosed.custom_rules, additional_business_days: [date] } };
    expect(addBusinessDays({ start_date: "2016-03-01", days, ...args }).result.date).toBe(date);
  });
  it("checks coverage even on intermediate days, overrides and zero shifts", () => {
    expect(() => isBusinessDay({ date: "1999-12-31" })).toThrowError(expect.objectContaining({ code: "OUT_OF_RANGE" }));
    expect(isBusinessDay({ date: "2000-01-01" }).data_status).toBe("official");
    expect(() => addBusinessDays({ start_date: "2000-01-01", days: -1 })).toThrowError(expect.objectContaining({ code: "OUT_OF_RANGE" }));
    expect(() => addBusinessDays({ start_date: "2028-02-29", days: 0 })).toThrowError(expect.objectContaining({ code: "DATA_UNAVAILABLE" }));
    expect(() => addBusinessDays({ start_date: "2027-12-31", days: 1, custom_rules: { additional_business_days: ["2028-01-01"] } }))
      .toThrowError(expect.objectContaining({ code: "DATA_UNAVAILABLE" }));
    expect(addBusinessDays({ start_date: "2027-12-31", days: 1, calendar_type: "bank", allow_estimated: true }))
      .toMatchObject({ data_status: "mixed", complete: true, result: { date: "2028-01-04" } });
    expect(isBusinessDay({ date: "2028-02-29", allow_estimated: true })).toMatchObject({
      data_status: "estimated", result: { weekday: 2, is_business_day: true },
    });
    expect(() => isBusinessDay({ date: "2033-01-01", allow_estimated: true })).toThrowError(expect.objectContaining({ code: "OUT_OF_RANGE" }));
  });
});

describe("counting and groups", () => {
  const interval = { start_date: "2026-12-30", end_date: "2027-01-04" };
  it.each([
    ["bank", true, true, 6, 2], ["standard", true, true, 6, 3], ["bank", false, false, 4, 0],
    ["bank", true, false, 5, 1], ["bank", false, true, 5, 1],
  ] as const)("counts %s with included endpoints %s/%s", (calendar_type, include_start, include_end, days, business) => {
    expect(countBusinessDays({ ...interval, calendar_type, include_start, include_end }).result).toMatchObject({
      calendar_days: days, business_days: business, closed_days: days - business, business_ratio: business / days, groups: [],
    });
  });
  it.each([[false, false], [true, false], [false, true]])("returns an empty same-day interval for %s/%s", (include_start, include_end) => {
    expect(countBusinessDays({ start_date: "2027-01-04", end_date: "2027-01-04", include_start, include_end }).result)
      .toEqual({ calendar_days: 0, business_days: 0, closed_days: 0, reason_counts: {}, business_ratio: null, groups: [] });
  });
  it("partitions by month, civil quarter and ISO weekday across New Year", () => {
    const groups = (group_by: "month" | "quarter" | "weekday") => countBusinessDays({ ...interval, group_by }).result.groups
      .map(g => [g.key, g.calendar_days, g.business_days]);
    expect(groups("month")).toEqual([["2026-12", 2, 2], ["2027-01", 4, 1]]);
    expect(groups("quarter")).toEqual([["2026-Q4", 2, 2], ["2027-Q1", 4, 1]]);
    expect(groups("weekday")).toEqual([[1, 1, 1], [3, 1, 1], [4, 1, 1], [5, 1, 0], [6, 1, 0], [7, 1, 0]]);
  });
  it("handles the exclusive ten-year anniversary of Feb 29 and rejects reversed endpoints", () => {
    const start_date = "2012-02-29";
    expect(countBusinessDays({ start_date, end_date: "2022-02-28" }).result.calendar_days).toBe(3653);
    expect(() => countBusinessDays({ start_date, end_date: "2022-03-01", include_end: false }))
      .toThrowError(expect.objectContaining({ code: "OUT_OF_RANGE" }));
    expect(() => countBusinessDays({ start_date, end_date: "2012-02-28" }))
      .toThrowError(expect.objectContaining({ code: "INVALID_ARGUMENT", field: "end_date" }));
  });
  it("requires coverage for included days and reports forecast provenance", () => {
    const end = { start_date: "2027-12-31", end_date: "2028-01-01" };
    expect(() => countBusinessDays(end)).toThrowError(expect.objectContaining({ code: "DATA_UNAVAILABLE" }));
    expect(countBusinessDays({ ...end, include_end: false }).data_status).toBe("official");
    expect(countBusinessDays({ ...end, allow_estimated: true })).toMatchObject({ data_status: "mixed", result: { business_days: 1 } });
  });
});

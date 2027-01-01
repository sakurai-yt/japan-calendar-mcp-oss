import { describe, expect, it } from "vitest";
import { adjustPaymentDate, getBankBusinessDays, getFiscalCalendar } from "../src/index.js";

const allClosed = { calendar_type: "custom" as const, custom_rules: { weekend_days: [1, 2, 3, 4, 5, 6, 7] } };

describe("payment dates", () => {
  it.each([[2026.5, 1, 15, "year"], [2026, 13, 15, "month"], [2026, 1, 32, "day"], [2026, 1, 0, "day"]] as const)(
    "rejects %i/%i/%i and identifies the field", (year, month, day, field) => {
      expect(() => adjustPaymentDate({ year, month, day, adjustment: "none" }))
        .toThrowError(expect.objectContaining({ code: "INVALID_ARGUMENT", field }));
    });
  it.each([
    [2027, 4, 25, "preceding", "2027-04-25", "2027-04-23", -2],
    [2026, 12, 27, "following", "2026-12-27", "2026-12-28", 1],
    [2026, 12, "last", "following", "2026-12-31", "2027-01-04", 4],
    [2026, 12, "last", "modified_following", "2026-12-31", "2026-12-30", -1],
    [2027, 5, 1, "preceding", "2027-05-01", "2027-04-30", -1],
    [2027, 5, 1, "modified_preceding", "2027-05-01", "2027-05-06", 5],
    [2027, 5, 15, "modified_following", "2027-05-15", "2027-05-17", 2],
    [2027, 5, 15, "modified_preceding", "2027-05-15", "2027-05-14", -1],
    [2027, 2, 31, "following", "2027-02-28", "2027-03-01", 1],
    [2027, 2, 31, "none", "2027-02-28", "2027-02-28", 0],
    [2024, 2, 30, "preceding", "2024-02-29", "2024-02-29", 0],
  ] as const)("adjusts %i/%i/%s by %s", (year, month, day, adjustment, original, adjusted, shift) => {
    const response = adjustPaymentDate({ year, month, day, adjustment });
    expect(response.calendar_type).toBe("bank");
    expect(response.result.payments).toHaveLength(1);
    expect(response.result.payments[0]).toMatchObject({
      year, month, requested_day: day, original_date: original, adjusted_date: adjusted, shift_days: shift,
    });
  });

  it.each(["none", "following", "preceding", "modified_following", "modified_preceding"] as const)(
    "%s keeps an open original date", adjustment => {
      expect(adjustPaymentDate({ year: 2026, month: 12, day: 30, adjustment }).result.payments[0])
        .toMatchObject({ adjusted_date: "2026-12-30", shift_days: 0, reasons: [] });
    });
  it.each(["modified_following", "modified_preceding"] as const)("%s fails for a fully closed month", adjustment => {
    for (const period of [{ month: 3 }, {}]) {
      expect(() => adjustPaymentDate({ year: 2026, day: 15, adjustment, ...period, ...allClosed }))
        .toThrowError(expect.objectContaining({ code: "NO_BUSINESS_DAY", field: "adjustment" }));
    }
  });
  it("stays in the original month when reversing at the coverage boundary", () => {
    const args = { year: 2027, month: 12, day: "last" } as const;
    expect(adjustPaymentDate({ ...args, adjustment: "modified_following" })).toMatchObject({
      data_status: "official", result: { payments: [{ adjusted_date: "2027-12-30", shift_days: -1 }] },
    });
    expect(() => adjustPaymentDate({ ...args, adjustment: "following" }))
      .toThrowError(expect.objectContaining({ code: "DATA_UNAVAILABLE", field: "adjustment" }));
    expect(adjustPaymentDate({ ...args, adjustment: "following", allow_estimated: true })).toMatchObject({
      data_status: "mixed", result: { payments: [{ month: 12, adjusted_date: "2028-01-04" }] },
    });
  });
  it("can follow a custom schedule up to the next reopening within published data", () => {
    const response = adjustPaymentDate({ year: 2010, month: 1, day: 1, adjustment: "following",
      ...allClosed, custom_rules: { ...allClosed.custom_rules, additional_business_days: ["2021-01-04"] } });
    expect(response.result.payments[0]).toMatchObject({ original_date: "2010-01-01", adjusted_date: "2021-01-04" });
  });
  it("preserves 12 payment slots and counts only completed months when a search runs out of data", () => {
    const response = adjustPaymentDate({ year: 2027, day: "last", adjustment: "following" });
    expect(response.result.payments.map(p => p?.shift_days ?? null)).toEqual([1, 1, 0, 0, 0, 0, 2, 0, 0, 1, 0, null]);
    expect(response).toMatchObject({
      complete: false, missing_months: ["2027-12"], data_status: "official",
      result: { total_shift_days: null, available_subtotal: 5, available_month_count: 11 },
    });
    const available = adjustPaymentDate({ year: 2026, day: "last", adjustment: "following" });
    expect(available).toMatchObject({ complete: true, result: { total_shift_days: 11, available_month_count: 12 } });
    expect(available.result.payments.at(-1)).toMatchObject({ month: 12, adjusted_date: "2027-01-04" });
  });
  it("represents a wholly unavailable year without fabricating payments", () => {
    const response = adjustPaymentDate({ year: 2028, day: 15, adjustment: "none" });
    expect(response.missing_months).toHaveLength(12);
    expect(response).toMatchObject({ complete: false, data_status: "unavailable",
      result: { payments: Array(12).fill(null), available_subtotal: 0, available_month_count: 0, total_shift_days: null } });
  });
});

describe("bank month", () => {
  it("lists the exact 22 dates in December 2026", () => {
    const response = getBankBusinessDays({ year: 2026, month: 12, include_dates: true, ordinal: -1 });
    expect(response.result).toEqual({
      business_day_count: 22, first_business_day: "2026-12-01", last_business_day: "2026-12-30",
      nth_business_day: "2026-12-30",
      dates: [1, 2, 3, 4, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 28, 29, 30]
        .map(day => "2026-12-" + String(day).padStart(2, "0")),
    });
    expect(getBankBusinessDays({ year: 2026, month: 12 }).result).toEqual({
      business_day_count: 22, first_business_day: "2026-12-01", last_business_day: "2026-12-30",
    });
  });
  it.each([[1, "2026-12-01"], [-22, "2026-12-01"], [22, "2026-12-30"], [23, null], [-31, null]] as const)(
    "looks up ordinal %i", (ordinal, expected) => {
      const response = getBankBusinessDays({ year: 2026, month: 12, ordinal, locale: "en" });
      expect(response.result.nth_business_day).toBe(expected);
      expect(response.warnings).toEqual(expected ? [] : ["No business day at the requested ordinal."]);
    });
  it.each([-32, 0, 32, 1.5])("rejects ordinal %i", ordinal => {
    expect(() => getBankBusinessDays({ year: 2026, month: 1, ordinal }))
      .toThrowError(expect.objectContaining({ code: "INVALID_ARGUMENT", field: "ordinal" }));
  });
  it("enforces a fixed bank model and explicit forecast opt-in", () => {
    const overridden = { year: 2026, month: 12, custom_rules: { weekend_days: [] } };
    expect(() => getBankBusinessDays(overridden)).toThrowError(expect.objectContaining({ code: "INVALID_ARGUMENT" }));
    expect(() => getBankBusinessDays({ year: 2028, month: 1 })).toThrowError(expect.objectContaining({ code: "DATA_UNAVAILABLE" }));
  });
});

describe("fiscal calendar", () => {
  // Fixed fixtures counted independently from the Cabinet Office CSV and the
  // 2028 Q1 holidays (including the March 20 equinox), using Python datetime.
  it.each([
    ["standard", [21, 18, 22, 21, 21, 20, 20, 20, 23, 20, 19, 22], 186, 247, [61, 62, 63, 61]],
    ["bank", [21, 18, 22, 21, 21, 20, 20, 20, 22, 19, 19, 22], 185, 245, [61, 62, 62, 60]],
  ] as const)("matches the published subtotal and opt-in annual total for %s", (calendar_type, counts, subtotal, total, quarters) => {
    const args = { fiscal_year: 2027, calendar_type, locale: "en" } as const;
    const partial = getFiscalCalendar(args);
    expect(partial).toMatchObject({
      complete: false, data_status: "official", missing_months: ["2028-01", "2028-02", "2028-03"],
      result: { annual_total: null, available_subtotal: subtotal, available_month_count: 9 },
    });
    expect(partial.result.months.map(m => m.business_day_count)).toEqual([...counts.slice(0, 9), null, null, null]);
    expect(partial.result.months.slice(9)).toEqual([1, 2, 3].map(month => ({
      year: 2028, month, data_status: "unavailable", business_day_count: null, first_business_day: null, last_business_day: null,
    })));
    expect(partial.result.quarters.map(q => q.business_days)).toEqual([...quarters.slice(0, 3), null]);
    const forecast = getFiscalCalendar({ ...args, allow_estimated: true });
    expect(forecast).toMatchObject({ complete: true, data_status: "mixed", missing_months: [],
      result: { annual_total: total, available_subtotal: total, available_month_count: 12 } });
    expect(forecast.warnings.some(w => w.includes("legislation"))).toBe(true);
    expect(forecast.result.months.map(m => m.business_day_count)).toEqual(counts);
    expect(forecast.result.months.map(m => m.data_status)).toEqual([...Array(9).fill("official"), ...Array(3).fill("estimated")]);
    expect(forecast.result.quarters.map(q => q.business_days)).toEqual(quarters);
  });
  it("starts quarters at the requested month and makes a partially missing quarter null", () => {
    const response = getFiscalCalendar({ fiscal_year: 2027, start_month: 11 });
    expect(response.result.quarters[0]).toEqual({ quarter: 1, business_days: null, available_subtotal: 43, available_month_count: 2 });
    expect(response.result.months.at(0)).toMatchObject({ year: 2027, month: 11, first_business_day: "2027-11-01", last_business_day: "2027-11-30" });
    expect(response.result.months.at(-1)).toMatchObject({ year: 2028, month: 10 });
  });
  it("distinguishes zero open days from unavailable months", () => {
    const closed = getFiscalCalendar({ fiscal_year: 2026, ...allClosed });
    expect(closed).toMatchObject({ complete: true, data_status: "official", result: { annual_total: 0, available_month_count: 12 } });
    for (const month of closed.result.months) expect(month).toMatchObject({ business_day_count: 0, first_business_day: null, last_business_day: null });
    const missing = getFiscalCalendar({ fiscal_year: 2033, allow_estimated: true });
    expect(missing).toMatchObject({ complete: false, data_status: "unavailable",
      result: { annual_total: null, available_subtotal: 0, available_month_count: 0 } });
    expect(missing.missing_months).toHaveLength(12);
  });
  it("resumes at the historical baseline and stops at the forecast horizon", () => {
    const early = getFiscalCalendar({ fiscal_year: 1999 });
    expect(early.result.available_month_count).toBe(3);
    expect(early.result.months[9]).toMatchObject({ year: 2000, month: 1, data_status: "official" });
    const late = getFiscalCalendar({ fiscal_year: 2032, allow_estimated: true });
    expect(late).toMatchObject({ complete: false, data_status: "estimated", missing_months: ["2033-01", "2033-02", "2033-03"],
      result: { available_month_count: 9, annual_total: null } });
  });
});

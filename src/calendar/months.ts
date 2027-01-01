import type { z } from "zod";
import { civilDay, dateLabel } from "./dates.js";
import { bankInput, CalendarError, fiscalInput, parseInput } from "./inputs.js";
import { BusinessCalendar, missingCalendarData } from "./model.js";

function businessDates(calendar: BusinessCalendar, year: number, month: number, field: string) {
  const dates: string[] = [];
  const end = civilDay(year, month + 1, 1);
  for (let day = civilDay(year, month, 1); day < end; day++) {
    const info = calendar.inspect(day, field);
    if (info.is_business_day) dates.push(info.date);
  }
  return dates;
}

function monthSummary(dates: string[]) {
  return {
    business_day_count: dates.length, first_business_day: dates.at(0) ?? null,
    last_business_day: dates.at(-1) ?? null,
  };
}

export function getBankBusinessDays(input: z.input<typeof bankInput>) {
  const args = parseInput(bankInput, input);
  const calendar = new BusinessCalendar({ ...args, calendar_type: "bank" });
  const dates = businessDates(calendar, args.year, args.month, "year");
  const ordinal = args.ordinal;
  const nth = ordinal === undefined ? null : dates.at(ordinal > 0 ? ordinal - 1 : ordinal) ?? null;
  const warnings: string[] = [];
  if (ordinal !== undefined && nth === null) warnings.push(args.locale === "ja"
    ? "指定した順番の営業日はありません。" : "No business day at the requested ordinal.");
  return calendar.response({
    ...monthSummary(dates), ...(args.include_dates ? { dates } : {}),
    ...(ordinal !== undefined ? { nth_business_day: nth } : {}),
  }, [args.year], [], warnings);
}

type FiscalMonth = {
  year: number; month: number; data_status: "official" | "estimated" | "unavailable";
  business_day_count: number | null; first_business_day: string | null; last_business_day: string | null;
};

function summarizeMonths(months: FiscalMonth[]) {
  const available = months.map(m => m.business_day_count).filter(count => count !== null);
  const subtotal = available.reduce((sum, count) => sum + count, 0);
  return {
    total: available.length === months.length ? subtotal : null,
    available_subtotal: subtotal, available_month_count: available.length,
  };
}

export function getFiscalCalendar(input: z.input<typeof fiscalInput>) {
  const args = parseInput(fiscalInput, input);
  if (args.fiscal_year === 9999 && args.start_month > 1) throw new CalendarError("OUT_OF_RANGE", "fiscal_year", args.locale);
  const calendar = new BusinessCalendar(args);
  const months: FiscalMonth[] = [];
  const missing: string[] = [];
  const years = new Set<number>();
  for (let offset = 0; offset < 12; offset++) {
    const index = args.start_month - 1 + offset;
    const year = args.fiscal_year + Math.floor(index / 12);
    const month = index % 12 + 1;
    try {
      const data = calendar.year(year, "fiscal_year");
      const dates = businessDates(calendar, year, month, "fiscal_year");
      months.push({ year, month, data_status: data.data_status, ...monthSummary(dates) });
      years.add(year);
    } catch (error) {
      if (!missingCalendarData(error)) throw error;
      missing.push(dateLabel(civilDay(year, month, 1)).slice(0, 7));
      months.push({ year, month, data_status: "unavailable", business_day_count: null,
        first_business_day: null, last_business_day: null });
    }
  }
  const quarters = [0, 3, 6, 9].map((start, index) => {
    const { total, ...available } = summarizeMonths(months.slice(start, start + 3));
    return { quarter: index + 1, business_days: total, ...available };
  });
  const { total, ...available } = summarizeMonths(months);
  return calendar.response({ months, quarters, annual_total: total, ...available }, years, missing);
}

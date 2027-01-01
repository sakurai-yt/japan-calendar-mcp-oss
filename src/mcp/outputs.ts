import { z } from "zod";
import { calendarType } from "../calendar/inputs.js";

const date = z.iso.date();
const weekday = z.int().min(1).max(7);
const holidayKind = z.enum(["national", "substitute", "citizens", "special"]);
const reasons = z.array(z.strictObject({
  code: z.union([holidayKind, z.enum(["weekend", "bank_holiday", "government_holiday",
    "additional_holiday", "holiday_range", "additional_business_day"])]),
  label: z.string(),
}));
const count = z.int().nonnegative();
const metadata = z.strictObject({
  data_status: z.enum(["official", "estimated", "mixed", "unavailable"])
    .describe("取得済みデータの区分 / Provenance of available data"),
  complete: z.boolean(),
  missing_months: z.array(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)),
  data_version: z.string(), as_of: date, sources: z.array(z.string()), warnings: z.array(z.string()),
});
const calendar = metadata.extend({ calendar_type: calendarType, custom_rules_applied: z.boolean() });
const counts = z.strictObject({
  calendar_days: count, business_days: count, closed_days: count,
  reason_counts: z.record(z.string(), count), business_ratio: z.number().min(0).max(1).nullable(),
});
const monthDates = { first_business_day: date.nullable(), last_business_day: date.nullable() };
const available = {
  available_month_count: count.max(12).describe("取得できた月数 / Number of available months"),
  available_subtotal: z.int().describe("取得できた月のみの小計 / Subtotal over available months"),
};

export const holidayOutput = metadata.extend({ result: z.strictObject({
  holidays: z.array(z.strictObject({ date, weekday, name: z.string(), kind: holidayKind })),
}) });
export const dayOutput = calendar.extend({ result: z.strictObject({ date, weekday, is_business_day: z.boolean(), reasons }) });
export const addOutput = calendar.extend({ result: z.strictObject({ date, weekday, days: z.int() }) });
export const countOutput = calendar.extend({ result: counts.extend({
  groups: z.array(counts.extend({ key: z.union([z.string(), weekday]) })),
}) });
export const paymentOutput = calendar.extend({ result: z.strictObject({
  payments: z.array(z.strictObject({
    year: z.int(), month: z.int().min(1).max(12), requested_day: z.union([z.int().min(1).max(31), z.literal("last")]),
    original_date: date, adjusted_date: date, shift_days: z.int(), reasons,
  }).nullable()),
  total_shift_days: z.int().nullable(), ...available,
}) });
export const bankOutput = calendar.extend({ result: z.strictObject({
  ...monthDates, business_day_count: count, dates: z.array(date).optional(), nth_business_day: date.nullable().optional(),
}) });
export const fiscalOutput = calendar.extend({ result: z.strictObject({
  months: z.array(z.strictObject({
    year: z.int(), month: z.int().min(1).max(12), data_status: z.enum(["official", "estimated", "unavailable"]),
    business_day_count: count.nullable(), ...monthDates,
  })).length(12),
  quarters: z.array(z.strictObject({ quarter: z.int().min(1).max(4), business_days: count.nullable(), ...available })).length(4),
  annual_total: count.nullable(), ...available,
}) });
export const errorOutput = z.strictObject({
  isError: z.literal(true),
  code: z.enum(["INVALID_ARGUMENT", "OUT_OF_RANGE", "DATA_UNAVAILABLE", "SEARCH_LIMIT", "NO_BUSINESS_DAY", "INTERNAL_ERROR"]),
  message: z.string(), field: z.string(),
});

import { z } from "zod";
import type { Locale } from "../holidays/names.js";

export const commonOptions = z.strictObject({
  locale: z.enum(["ja", "en"]).default("ja").describe("応答言語 / Response language"),
  allow_estimated: z.boolean().default(false).describe("未公表年の予測を許可 / Allow forecasts for unpublished years"),
});

const date = z.iso.date().describe("日本時間の暦日 / JST calendar date (YYYY-MM-DD)");
const customRules = z.strictObject({
  weekend_days: z.array(z.int().min(1).max(7)).optional().describe("休業曜日（月曜1〜日曜7、custom専用） / Closed weekdays (Mon=1 to Sun=7, custom only)"),
  exclude_national_holidays: z.boolean().optional().describe("祝日を休業とする（custom専用） / Close on national holidays (custom only)"),
  additional_holidays: z.array(date).optional().describe("追加休業日 / Additional closed dates"),
  additional_business_days: z.array(date).optional().describe("追加営業日 / Additional open dates"),
  holiday_ranges: z.array(z.strictObject({ start: date, end: date })).optional().describe("両端を含む休業期間 / Inclusive closure periods"),
});

export const calendarType = z.enum(["standard", "bank", "government", "custom"]);
const model = commonOptions.extend({
  calendar_type: calendarType.default("standard").describe("営業日モデル / Business calendar model"),
  custom_rules: customRules.optional().describe("今回だけ適用する独自条件（追加指定は計500日まで） / Per-call overrides (up to 500 distinct added dates)"),
});
export type CalendarOptions = z.output<typeof model>;
const year = z.int().min(1).max(9999).describe("西暦年 / Calendar year");
const month = z.int().min(1).max(12).describe("月 / Calendar month");

export const holidayInput = commonOptions.extend({ year, month: month.optional() });
export const dayInput = model.extend({ date });
export const addInput = model.extend({
  start_date: date,
  // The calculator reports OUT_OF_RANGE for integral offsets beyond this limit.
  days: z.int().meta({ minimum: -3650, maximum: 3650, description: "移動営業日数 / Signed business-day offset" }),
  include_start: z.boolean().default(false).describe("起算日を含む / Count the start date if open"),
});
export const countInput = model.extend({
  start_date: date, end_date: date,
  include_start: z.boolean().default(true).describe("開始日を含む / Include the start date"),
  include_end: z.boolean().default(true).describe("終了日を含む / Include the end date"),
  group_by: z.enum(["none", "month", "quarter", "weekday"]).default("none").describe("集計単位 / Grouping interval"),
});
export const paymentInput = model.extend({
  calendar_type: calendarType.default("bank").describe("営業日モデル / Business calendar model"),
  year, month: month.optional(), day: z.union([z.int().min(1).max(31), z.literal("last")]).describe("支払日または月末 / Payment day or last day of month"),
  adjustment: z.enum(["preceding", "following", "modified_following", "modified_preceding", "none"]).describe("休業日の補正方式 / Adjustment convention for closed days"),
});
export const bankInput = commonOptions.extend({
  year, month, include_dates: z.boolean().default(false).describe("日付一覧を含む / Include every open date"),
  ordinal: z.union([z.int().min(-31).max(-1), z.int().min(1).max(31)]).optional()
    .describe("正は月初から、負は月末からの順位 / Position from the start (+) or end (−)"),
});
export const fiscalInput = model.extend({
  fiscal_year: year.describe("年度の開始年 / Starting year of the fiscal year"),
  start_month: month.default(4).describe("年度の開始月 / First fiscal month"),
});

const messages = {
  INTERNAL_ERROR: ["計算を完了できませんでした。", "The calculation could not be completed."],
  INVALID_ARGUMENT: ["入力値が正しくありません。", "Invalid argument."],
  OUT_OF_RANGE: ["対応範囲を超えています。", "Outside the supported range."],
  DATA_UNAVAILABLE: ["必要な祝日データを利用できません。", "Required holiday data is unavailable."],
  SEARCH_LIMIT: ["10暦年以内に営業日を特定できません。", "Search exceeded ten calendar years."],
  NO_BUSINESS_DAY: ["対象月に営業日がありません。", "No business day in the requested month."],
} as const;

export class CalendarError extends Error {
  readonly isError = true;
  constructor(readonly code: keyof typeof messages, readonly field: string, locale: Locale) {
    super(messages[code][locale === "ja" ? 0 : 1]);
    this.name = "CalendarError";
  }
  toJSON() {
    return { isError: this.isError, code: this.code, message: this.message, field: this.field };
  }
}

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const locale = input && typeof input === "object" && "locale" in input && input.locale === "en" ? "en" : "ja";
  const field = parsed.error.issues[0]?.path.join(".") || "input";
  throw new CalendarError("INVALID_ARGUMENT", field, locale);
}

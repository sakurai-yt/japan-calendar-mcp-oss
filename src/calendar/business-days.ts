import type { z } from "zod";
import { dateLabel, parseDay, tenYearsFrom, utcDate, weekday, yearsBetween } from "./dates.js";
import { addInput, CalendarError, countInput, dayInput, parseInput } from "./inputs.js";
import { BusinessCalendar } from "./model.js";

export function isBusinessDay(input: z.input<typeof dayInput>) {
  const args = parseInput(dayInput, input);
  const calendar = new BusinessCalendar(args);
  const day = parseDay(args.date);
  return calendar.response(calendar.inspect(day, "date"), [utcDate(day).getUTCFullYear()]);
}

// With no explicit limit, inspect() stops at the first day without model data.
export function findBusinessDay(calendar: BusinessCalendar, first: number, limit: number | undefined,
  direction: 1 | -1, remaining: number, field: string) {
  for (let day = first; limit === undefined || direction * (limit - day) >= 0; day += direction) {
    if (!calendar.inspect(day, field).is_business_day) continue;
    remaining--;
    if (remaining === 0) return day;
  }
  return null;
}

export function addBusinessDays(input: z.input<typeof addInput>) {
  const args = parseInput(addInput, input);
  if (Math.abs(args.days) > 3650) throw new CalendarError("OUT_OF_RANGE", "days", args.locale);
  const calendar = new BusinessCalendar(args);
  const start = parseDay(args.start_date);
  calendar.year(utcDate(start).getUTCFullYear(), "start_date");
  let day = start;
  if (args.days !== 0) {
    const direction = args.days > 0 ? 1 : -1;
    const found = findBusinessDay(calendar, args.include_start ? start : start + direction,
      tenYearsFrom(start, direction), direction, Math.abs(args.days), "days");
    if (found === null) throw new CalendarError("SEARCH_LIMIT", "days", args.locale);
    day = found;
  }
  return calendar.response({ date: dateLabel(day), weekday: weekday(day), days: args.days }, yearsBetween(start, day));
}

function emptyCounts() {
  return { calendar_days: 0, business_days: 0, closed_days: 0, reason_counts: {} as Record<string, number> };
}

function countDay(counts: ReturnType<typeof emptyCounts>, day: ReturnType<BusinessCalendar["inspect"]>) {
  counts.calendar_days++;
  if (day.is_business_day) {
    counts.business_days++;
    return;
  }
  counts.closed_days++;
  for (const { code } of day.reasons) counts.reason_counts[code] = (counts.reason_counts[code] ?? 0) + 1;
}

function withRatio(counts: ReturnType<typeof emptyCounts>) {
  return { ...counts, business_ratio: counts.calendar_days ? counts.business_days / counts.calendar_days : null };
}

export function countBusinessDays(input: z.input<typeof countInput>) {
  const args = parseInput(countInput, input);
  const start = parseDay(args.start_date);
  const end = parseDay(args.end_date);
  if (end < start) throw new CalendarError("INVALID_ARGUMENT", "end_date", args.locale);
  if (end >= tenYearsFrom(start, 1)) throw new CalendarError("OUT_OF_RANGE", "end_date", args.locale);
  const calendar = new BusinessCalendar(args);
  const first = start + (args.include_start ? 0 : 1);
  const last = end - (args.include_end ? 0 : 1);
  const total = emptyCounts();
  const groups = new Map<string | number, ReturnType<typeof emptyCounts>>();
  const years = new Set<number>();
  for (let day = first; day <= last; day++) {
    const info = calendar.inspect(day, day === first ? "start_date" : "end_date");
    years.add(utcDate(day).getUTCFullYear());
    countDay(total, info);
    if (args.group_by === "none") continue;
    let key: string | number = info.weekday;
    if (args.group_by === "month") key = info.date.slice(0, 7);
    if (args.group_by === "quarter") key = info.date.slice(0, 4) + "-Q" + (Math.floor(utcDate(day).getUTCMonth() / 3) + 1);
    const counts = groups.get(key) ?? emptyCounts();
    countDay(counts, info);
    groups.set(key, counts);
  }
  const sortedGroups = [...groups.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const result = { ...withRatio(total), groups: sortedGroups.map(([key, counts]) => ({ key, ...withRatio(counts) })) };
  if (years.size === 0) {
    const year = utcDate(start).getUTCFullYear();
    calendar.year(year, "start_date");
    years.add(year);
  }
  return calendar.response(result, years);
}

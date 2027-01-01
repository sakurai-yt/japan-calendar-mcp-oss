import type { z } from "zod";
import { findBusinessDay } from "./business-days.js";
import { civilDay, dateLabel, yearsBetween } from "./dates.js";
import { CalendarError, parseInput, paymentInput } from "./inputs.js";
import { BusinessCalendar, missingCalendarData } from "./model.js";

function paymentForMonth(calendar: BusinessCalendar, args: z.output<typeof paymentInput>, month: number) {
  const first = civilDay(args.year, month, 1);
  const last = civilDay(args.year, month + 1, 0);
  const original = args.day === "last" ? last : Math.min(first + args.day - 1, last);
  const info = calendar.inspect(original, "year");
  let adjusted = original;
  if (!info.is_business_day && args.adjustment !== "none") {
    const forward = args.adjustment === "following" || args.adjustment === "modified_following";
    const direction = forward ? 1 : -1;
    const modified = args.adjustment.startsWith("modified_");
    const limit = modified ? (forward ? last : first) : undefined;
    let found = findBusinessDay(calendar, original + direction, limit, direction, 1, "adjustment");
    if (found === null) {
      // Once the month boundary is reached, only the opposite side of the
      // original date can provide a valid answer. No adjacent month's data is needed.
      found = findBusinessDay(calendar, original - direction, forward ? first : last, forward ? -1 : 1, 1, "adjustment");
    }
    if (found === null) throw new CalendarError("NO_BUSINESS_DAY", "adjustment", args.locale);
    adjusted = found;
  }
  return {
    years: yearsBetween(original, adjusted),
    payment: {
      year: args.year, month, requested_day: args.day, original_date: info.date, adjusted_date: dateLabel(adjusted),
      shift_days: adjusted - original, reasons: info.reasons,
    },
  };
}

export function adjustPaymentDate(input: z.input<typeof paymentInput>) {
  const args = parseInput(paymentInput, input);
  const calendar = new BusinessCalendar(args);
  const years = new Set<number>();
  const payments: (ReturnType<typeof paymentForMonth>["payment"] | null)[] = [];
  const missing: string[] = [];
  let subtotal = 0;
  const first = args.month ?? 1;
  const last = args.month ?? 12;
  for (let month = first; month <= last; month++) {
    try {
      const entry = paymentForMonth(calendar, args, month);
      payments.push(entry.payment);
      subtotal += entry.payment.shift_days;
      for (const year of entry.years) years.add(year);
    } catch (error) {
      if (args.month !== undefined || !missingCalendarData(error)) throw error;
      payments.push(null);
      missing.push(dateLabel(civilDay(args.year, month, 1)).slice(0, 7));
    }
  }
  return calendar.response({
    payments, total_shift_days: missing.length ? null : subtotal, available_subtotal: subtotal,
    available_month_count: payments.length - missing.length,
  }, years, missing);
}

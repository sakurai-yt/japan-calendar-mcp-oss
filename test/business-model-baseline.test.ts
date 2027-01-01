import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { getBankBusinessDays, getFiscalCalendar } from "../src/index.js";

// Build the reference months from the original CSV, with an independent weekday
// counter anchored on Saturday, 2000-01-01. No production calendar helpers are used.
const bytes = readFileSync(new URL("../data/syukujitsu.csv", import.meta.url));
const rows = new TextDecoder("shift_jis").decode(bytes).trimEnd().split(/\r?\n/).slice(1);
const holidays = new Set(rows.map(row => row.split(",")[0]!.split("/").map(s => s.padStart(2, "0")).join("-")));

it.each(["standard", "bank", "government"] as const)("checks every baseline month against the CSV for %s", calendar_type => {
  let weekday = 6;
  for (let year = 2000; year <= 2027; year++) {
    const fiscal = getFiscalCalendar({ fiscal_year: year, start_month: 1, calendar_type });
    let annual = 0;
    for (let month = 1; month <= 12; month++) {
      const dates: string[] = [];
      const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
      for (let day = 1; day <= last; day++) {
        const mmdd = [month, day].map(n => String(n).padStart(2, "0")).join("-");
        const date = year + "-" + mmdd;
        const closure = calendar_type !== "standard" && (mmdd <= "01-03" ||
          mmdd >= (calendar_type === "bank" ? "12-31" : "12-29"));
        if (weekday <= 5 && !holidays.has(date) && !closure) dates.push(date);
        weekday = weekday % 7 + 1;
      }
      annual += dates.length;
      expect(fiscal.result.months[month - 1]).toEqual({
        year, month, data_status: "official", business_day_count: dates.length,
        first_business_day: dates.at(0), last_business_day: dates.at(-1),
      });
      if (calendar_type === "bank") {
        expect(getBankBusinessDays({ year, month, include_dates: true }).result.dates).toEqual(dates);
      }
    }
    expect(fiscal.result.annual_total).toBe(annual);
  }
});

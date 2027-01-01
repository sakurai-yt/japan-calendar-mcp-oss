import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import official from "../src/holidays/official.json" with { type: "json" };
import { holidaysForYear } from "../src/holidays/index.js";
import { deriveHolidays } from "../src/holidays/estimate.js";

it("compares every date and unedited name to the independent Shift_JIS source", () => {
  const bytes = readFileSync(new URL("../data/syukujitsu.csv", import.meta.url));
  const rows = new TextDecoder("shift_jis", { fatal: true }).decode(bytes).trimEnd().split(/\r?\n/).slice(1);
  expect(rows).toHaveLength(1067);
  const csvRows = Object.entries(official).map(([date, [name]]) => date.split("-").map(Number).join("/") + "," + name);
  expect(csvRows).toEqual(rows);
});

it("serves every published day in both languages with the same ISO weekday and kind", () => {
  const dates: string[] = [];
  for (let year = 1955; year <= 2027; year++) {
    const ja = holidaysForYear(year);
    const en = holidaysForYear(year, { locale: "en", allow_estimated: true });
    expect([ja.data_status, en.data_status]).toEqual(["official", "official"]);
    expect(ja.result!.length).toBeGreaterThan(0);
    expect(ja.result!.length).toBe(en.result!.length);
    ja.result!.forEach(({ date, weekday, kind, name }, i) => {
      dates.push(date);
      expect(name).toMatch(/[^\x00-\x7F]/);
      expect(en.result![i]).toMatchObject({ date, weekday, kind, name: expect.stringMatching(/^[A-Za-z][\x20-\x7e]+$/) });
      expect(weekday).toBe(new Date(date).getUTCDay() || 7);
    });
  }
  expect(dates).toEqual(Object.keys(official));
});

function on(date: string) {
  return holidaysForYear(Number(date.slice(0, 4)), { allow_estimated: true }).result?.find(row => row.date === date);
}

it.each([
  ["1959-04-10", "結婚の儀", "special"], ["1989-02-24", "大喪の礼", "special"],
  ["1990-11-12", "即位礼正殿の儀", "special"], ["1993-06-09", "結婚の儀", "special"],
  ["1987-05-04", "振替休日", "substitute"], ["1988-05-04", "国民の休日", "citizens"],
  ["2019-04-30", "国民の休日", "citizens"], ["2019-05-01", "天皇の即位の日", "special"],
  ["2019-05-02", "国民の休日", "citizens"], ["2019-05-06", "振替休日", "substitute"],
  ["2019-10-22", "即位礼正殿の儀", "special"],
  ["2020-07-23", "海の日", "national"], ["2020-07-24", "スポーツの日", "national"],
  ["2020-08-10", "山の日", "national"], ["2021-07-22", "海の日", "national"],
  ["2021-07-23", "スポーツの日", "national"], ["2021-08-08", "山の日", "national"],
  ["2021-08-09", "振替休日", "substitute"],
  ["2026-05-06", "振替休日", "substitute"], ["2026-09-22", "国民の休日", "citizens"],
])("%s is %s (%s)", (date, name, kind) => expect(on(date)).toMatchObject({ name, kind }));

it.each(["2019-02-23", "2019-12-23", "2020-07-20", "2020-08-11", "2020-10-12",
  "2021-07-19", "2021-08-11", "2021-10-11"])("excludes obsolete date %s", date => {
  expect(on(date)).toBeUndefined();
});

it.each([[2028, 20, 22], [2029, 20, 23], [2030, 20, 23], [2031, 21, 23], [2032, 20, 22]])(
  "requires opt-in for %i and matches both NAOJ equinox dates", (year, spring, autumn) => {
    expect(holidaysForYear(year)).toMatchObject({ data_status: "unavailable", complete: false, result: null });
    for (const locale of ["ja", "en"] as const) {
      const forecast = holidaysForYear(year, { allow_estimated: true, locale });
      expect(forecast).toMatchObject({ data_status: "estimated", complete: true });
      expect(forecast.warnings[0]).toContain(locale === "ja" ? "法改正" : "legislation");
      expect(forecast.result!.filter(row => row.kind === "national")).toHaveLength(16);
    }
    expect(on(`${year}-03-${spring}`)?.name).toBe("春分の日");
    expect(on(`${year}-09-${autumn}`)?.name).toBe("秋分の日");
  },
);

it("covers the leap day, moving Mondays, Sunday carry and a September bridge", () => {
  expect(new Date("2028-02-29").getUTCDay()).toBe(2);
  expect(on("2028-02-29")).toBeUndefined();
  expect(on("2028-01-10")?.name).toBe("成人の日");
  expect(on("2029-09-24")?.kind).toBe("substitute");
  expect(on("2032-09-21")?.kind).toBe("citizens");
});

it("derives holidays across Dec/Jan using only national days as anchors", () => {
  const days = deriveHolidays(new Map([["2028-12-31", "A"], ["2029-01-01", "B"], ["2029-01-03", "C"]]));
  expect(days.get("2029-01-02")?.kind).toBe("substitute");
  const bridge = deriveHolidays(new Map([["2028-12-30", "A"], ["2029-01-01", "B"]]));
  expect(bridge.get("2028-12-31")?.kind).toBe("citizens");
});

it.each([1954, 2033])("keeps %i unavailable even with estimates", year => {
  expect(holidaysForYear(year, { allow_estimated: true })).toMatchObject({
    data_status: "unavailable", complete: false, result: null,
  });
});

it("matches the full leap-year forecast using a fixed independent date list", () => {
  const result = holidaysForYear(2028, { allow_estimated: true }).result!;
  expect(result.map(row => row.date.slice(5))).toEqual([
    "01-01", "01-10", "02-11", "02-23", "03-20", "04-29", "05-03", "05-04", "05-05",
    "07-17", "08-11", "09-18", "09-22", "10-09", "11-03", "11-23",
  ]);
});

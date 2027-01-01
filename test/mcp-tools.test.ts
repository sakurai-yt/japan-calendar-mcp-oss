import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema, type CallToolResult, type Tool } from "@modelcontextprotocol/sdk/types.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BusinessCalendar } from "../src/calendar/model.js";
import { createServer } from "../src/index.js";

const server = createServer();
const client = new Client({ name: "calendar-contract-test", version: "1" });
let listed: Tool[];
beforeAll(async () => {
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  await client.connect(clientSide);
  // Listing also installs the SDK client's validators for structuredContent.
  listed = (await client.listTools()).tools;
});
afterAll(async () => { await client.close(); await server.close(); });

async function call(name: string, args: Record<string, unknown>) {
  return CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
}
function summary(reply: CallToolResult) {
  expect(reply.content).toHaveLength(1);
  const block = reply.content[0];
  if (block?.type !== "text") throw new Error("Expected a text summary");
  return block.text;
}
const cases = [
  { name: "get_holidays", args: { year: 2026, month: 9 }, result: {
    holidays: [
      { date: "2026-09-21", kind: "national" }, { date: "2026-09-22", kind: "citizens" },
      { date: "2026-09-23", kind: "national" },
    ] }, summary: ["3件", "3."], invalid: { year: 2026, month: 2.3 }, field: "month", future: { year: 2028 } },
  { name: "is_business_day", args: { date: "2026-05-06" },
    result: { is_business_day: false, weekday: 3, reasons: [{ code: "substitute" }] },
    summary: ["休業日", "closed"], invalid: { date: "2026-02-29" }, field: "date", future: { date: "2028-01-01" } },
  { name: "add_business_days", args: { start_date: "2026-12-22", days: 15, calendar_type: "bank" },
    result: { date: "2027-01-15", days: 15, weekday: 5 }, summary: ["営業日", "business days"],
    invalid: { start_date: "2026-12-22", days: 0.5 }, field: "days", future: { start_date: "2028-01-01", days: 0 } },
  { name: "count_business_days", args: { start_date: "2026-12-30", end_date: "2027-01-04", calendar_type: "bank" },
    result: { calendar_days: 6, business_days: 2, closed_days: 4, business_ratio: 1 / 3 },
    summary: ["営業日は2日", "2 are open"], invalid: { start_date: "2026-12-30", end_date: "2026-12-29" },
    field: "end_date", future: { start_date: "2028-01-01", end_date: "2028-01-02" } },
  { name: "adjust_payment_date", args: { year: 2027, month: 4, day: 25, adjustment: "preceding" },
    result: { payments: [{ original_date: "2027-04-25", adjusted_date: "2027-04-23", shift_days: -2 }] },
    summary: ["補正後は2027-04-23", "adjusted to 2027-04-23"], invalid: { year: 2027, day: 25, adjustment: "invalid" },
    field: "adjustment", future: { year: 2028, month: 1, day: 5, adjustment: "none" } },
  { name: "get_bank_business_days", args: { year: 2026, month: 12, ordinal: -1 },
    result: { business_day_count: 22, first_business_day: "2026-12-01", last_business_day: "2026-12-30", nth_business_day: "2026-12-30" },
    summary: ["22日", "22."], invalid: { year: 2026, month: 12, ordinal: 0 }, field: "ordinal", future: { year: 2028, month: 1 } },
  { name: "get_fiscal_calendar", args: { fiscal_year: 2027, start_month: 1, calendar_type: "bank" },
    result: { available_month_count: 12, annual_total: 244 }, summary: ["年度", "FY"],
    invalid: { fiscal_year: 2027, start_month: 13 }, field: "start_month", future: { fiscal_year: 2028 } },
] as const;

it("advertises exactly the seven specified tools, strict inputs, defaults and closed-world read-only annotations", () => {
  expect(listed.map(t => t.name).sort()).toEqual(cases.map(c => c.name).sort());
  for (const tool of listed) {
    expect(tool.description).toMatch(/[ぁ-んァ-ン一-龯]/);
    expect(tool.description).toMatch(/[A-Za-z]{4}/);
    expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
    expect(tool.inputSchema).toMatchObject({ type: "object", additionalProperties: false, properties: {
      locale: { default: "ja", enum: ["ja", "en"] }, allow_estimated: { default: false, type: "boolean" },
    } });
    expect(tool.inputSchema.required).not.toContain("locale");
    expect(tool.inputSchema.required).not.toContain("allow_estimated");
    expect(tool.outputSchema?.type).toBe("object");
  }
});

describe.each(["ja", "en"] as const)("MCP locale %s", locale => {
  const ja = locale === "ja";
  it.each(cases)("$name returns its structured result and a localized summary", async test => {
    const reply = await call(test.name, { ...test.args, locale });
    expect(reply.isError).toBeFalsy();
    expect(reply.structuredContent).toMatchObject({
      complete: true, data_status: "official", as_of: "2026-12-22", data_version: "2026-12-22.1",
      missing_months: [], warnings: [], sources: expect.arrayContaining([expect.stringContaining("cao.go.jp")]),
      result: test.result,
    });
    expect(summary(reply)).toContain(test.summary[ja ? 0 : 1]);
    if (test.name === "get_holidays") expect(reply.structuredContent?.result).toMatchObject({
      holidays: [{}, { name: ja ? "国民の休日" : "Citizens' Holiday" }, {}],
    });
    if (test.name === "is_business_day") expect(reply.structuredContent?.result).toMatchObject({
      reasons: [{ label: ja ? "振替休日" : "Substitute Holiday" }],
    });
  });
  it.each(cases)("$name reports a localized error with stable code and field", async test => {
    const reply = await call(test.name, { ...test.invalid, locale });
    const message = ja ? "入力値が正しくありません。" : "Invalid argument.";
    expect(reply.isError).toBe(true);
    expect(reply.structuredContent).toEqual({ isError: true, code: "INVALID_ARGUMENT", field: test.field, message });
    expect(summary(reply)).toContain(message);
  });
  it.each(cases)("$name uses a forecast only with explicit opt-in", async test => {
    const args = { ...test.future, locale };
    const off = await call(test.name, args);
    expect(await call(test.name, { ...args, allow_estimated: false })).toEqual(off);
    if (test.name === "get_fiscal_calendar") {
      expect(off.isError).toBeFalsy();
      expect(off.structuredContent).toMatchObject({ data_status: "unavailable", complete: false,
        result: { annual_total: null, available_month_count: 0, available_subtotal: 0 } });
    } else {
      expect(off.isError).toBe(true);
      expect(off.structuredContent?.code).toBe("DATA_UNAVAILABLE");
    }
    const on = await call(test.name, { ...args, allow_estimated: true });
    expect(on.structuredContent).toMatchObject({ complete: true, data_status: "estimated",
      warnings: [expect.stringContaining(ja ? "法改正" : "legislation")] });
    expect(summary(on)).toContain(ja ? "臨時休日" : "one-off holidays");
  });

  it.each([["standard", 186, 247], ["bank", 185, 245]] as const)("separates the %s fiscal subtotal from the annual total", async (calendar_type, subtotal, total) => {
    const args = { fiscal_year: 2027, calendar_type, locale };
    const partial = await call("get_fiscal_calendar", args);
    expect(partial.isError).toBeFalsy();
    expect(partial.structuredContent).toMatchObject({ complete: false, data_status: "official",
      missing_months: ["2028-01", "2028-02", "2028-03"],
      result: { annual_total: null, available_subtotal: subtotal, available_month_count: 9,
        months: expect.arrayContaining([1, 2, 3].map(month => ({ year: 2028, month, data_status: "unavailable",
          business_day_count: null, first_business_day: null, last_business_day: null }))),
        quarters: expect.arrayContaining([{ quarter: 4, business_days: null, available_month_count: 0, available_subtotal: 0 }]) } });
    expect(summary(partial)).toContain(String(subtotal));
    expect(summary(partial)).toContain(ja ? "年度合計は未確定" : "Annual total unavailable");
    const full = await call("get_fiscal_calendar", { ...args, allow_estimated: true });
    expect(full.structuredContent).toMatchObject({ complete: true, data_status: "mixed", missing_months: [],
      result: { annual_total: total, available_month_count: 12 } });
  });

  it("localizes calculation errors and hides unexpected exception details", async () => {
    const limit = await call("add_business_days", { start_date: "2000-01-01", days: 1, locale,
      calendar_type: "custom", custom_rules: { weekend_days: [1, 2, 3, 4, 5, 6, 7] } });
    expect(limit.isError).toBe(true);
    expect(limit.structuredContent).toMatchObject({ code: "SEARCH_LIMIT", field: "days",
      message: ja ? "10暦年以内に営業日を特定できません。" : "Search exceeded ten calendar years." });

    const stub = vi.spyOn(BusinessCalendar.prototype, "inspect").mockImplementationOnce(() => {
      throw new Error("PRIVATE_EXCEPTION");
    });
    try {
      const failure = await call("is_business_day", { date: "2026-12-22", locale });
      expect(failure.isError).toBe(true);
      expect(failure.structuredContent).toEqual({ isError: true, code: "INTERNAL_ERROR", field: "tool",
        message: ja ? "計算を完了できませんでした。" : "The calculation could not be completed." });
      expect(JSON.stringify(failure)).not.toMatch(/PRIVATE_EXCEPTION|2026-12-22|stack/);
    } finally {
      stub.mockRestore();
    }
  });

  it("retains the unavailable annual payment slot and the signed subtotal", async () => {
    const reply = await call("adjust_payment_date", { year: 2027, day: "last", adjustment: "following", locale });
    expect(reply.isError).toBeFalsy();
    expect(reply.structuredContent).toMatchObject({ complete: false, data_status: "official", missing_months: ["2027-12"],
      result: { payments: [...Array(11).fill(expect.any(Object)), null], total_shift_days: null,
        available_subtotal: 5, available_month_count: 11 } });
    expect(summary(reply)).toContain(ja ? "12か月中11か月" : "11 of 12 months");
  });
});

it("filters holidays by month including an empty month, with Japanese as default", async () => {
  const all = await call("get_holidays", { year: 2026 });
  expect(all.structuredContent?.result).toMatchObject({ holidays: expect.arrayContaining([
    { date: "2026-01-01", weekday: 4, name: "元日", kind: "national" },
  ]) });
  const reply = await call("get_holidays", { year: 2026, month: 6 });
  expect(reply.structuredContent).toMatchObject({ complete: true, data_status: "official", result: { holidays: [] } });
  expect(summary(reply)).toContain("0件");
});

it("rejects an unsupported year and never echoes malformed values or unknown keys", async () => {
  const outside = await call("get_holidays", { year: 2033, allow_estimated: true });
  expect(outside.structuredContent).toMatchObject({ code: "OUT_OF_RANGE", field: "year" });
  for (const args of [{ date: "PRIVATE_INPUT" }, { date: "2026-12-22", PRIVATE_INPUT: "extra" }]) {
    const reply = await call("is_business_day", args);
    expect(reply.isError).toBe(true);
    expect(JSON.stringify(reply)).not.toMatch(/PRIVATE_INPUT|ZodError|stack/);
  }
});

it("isolates per-call custom rules from concurrent and later reads", async () => {
  const args = { date: "2026-12-22" };
  const first = await call("is_business_day", args);
  const [closed, normal] = await Promise.all([
    call("is_business_day", { ...args, custom_rules: { additional_holidays: [args.date] } }),
    call("is_business_day", args),
  ]);
  expect(closed.structuredContent).toMatchObject({ custom_rules_applied: true, result: { is_business_day: false } });
  expect(normal.structuredContent).toMatchObject({ custom_rules_applied: false, result: { is_business_day: true } });
  expect(normal).toEqual(first);
  expect(await call("is_business_day", args)).toEqual(first);
});

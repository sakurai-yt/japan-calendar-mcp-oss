import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError, ToolSchema,
  type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { addBusinessDays, adjustPaymentDate, countBusinessDays, getBankBusinessDays,
  getFiscalCalendar, isBusinessDay } from "../calendar/index.js";
import { addInput, bankInput, CalendarError, countInput, dayInput, fiscalInput, holidayInput,
  parseInput, paymentInput } from "../calendar/inputs.js";
import { holidayMetadata, holidaysForYear } from "../holidays/index.js";
import { addOutput, bankOutput, countOutput, dayOutput, errorOutput, fiscalOutput, holidayOutput,
  paymentOutput } from "./outputs.js";

function getHolidays(args: z.output<typeof holidayInput>) {
  const { year, month, locale } = args;
  if (year < holidayMetadata.officialYears[0] || year > holidayMetadata.estimatedYears[1]) {
    throw new CalendarError("OUT_OF_RANGE", "year", locale);
  }
  const { result, ...metadata } = holidaysForYear(year, args);
  if (!result) throw new CalendarError("DATA_UNAVAILABLE", "year", locale);
  const holidays = month === undefined ? result : result.filter(h => Number(h.date.slice(5, 7)) === month);
  return { ...metadata, missing_months: [], result: { holidays } };
}

// The high-level SDK validator handles malformed inputs before tool callbacks.
// Handle list/call as a pair so validation errors use the same localized contract as calculation errors.
function defineTool<I extends z.ZodObject, R extends { result: object; warnings: string[] }>(
  name: string, description: string, input: I, output: z.ZodObject,
  calculate: (args: z.output<I>) => R,
  summarize: (result: R["result"], args: z.output<I>, japanese: boolean) => string,
) {
  const definition = ToolSchema.parse({
    name, description,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: z.toJSONSchema(input, { target: "draft-7", io: "input" }),
    outputSchema: { ...z.toJSONSchema(z.union([output, errorOutput]), { target: "draft-7" }), type: "object" },
  });
  function call(raw: Record<string, unknown>): CallToolResult {
    const japanese = raw.locale !== "en";
    try {
      const args = parseInput(input, raw);
      const response = calculate(args);
      output.parse(response);
      const summary = summarize(response.result, args, japanese);
      const text = [summary, ...response.warnings].join(" ");
      return { structuredContent: response, content: [{ type: "text", text }] };
    } catch (cause) {
      const error = cause instanceof CalendarError ? cause
        : new CalendarError("INTERNAL_ERROR", "tool", japanese ? "ja" : "en");
      return { isError: true, structuredContent: error.toJSON(),
        content: [{ type: "text", text: `${error.code} (${error.field}): ${error.message}` }] };
    }
  }
  return { definition, call };
}

const tools = [
  defineTool("get_holidays", "日本の祝日を年または月で一覧表示します。 List Japanese holidays for a year or month.",
    holidayInput, holidayOutput, getHolidays, ({ holidays }, { year, month }, ja) => {
      const period = month === undefined ? year : `${year}-${String(month).padStart(2, "0")}`;
      return ja ? `${period}の祝日・休日は${holidays.length}件です。` : `Holidays in ${period}: ${holidays.length}.`;
    }),
  defineTool("is_business_day", "指定日の営業判定と理由を返します。 Check whether a date is open and report the reasons.",
    dayInput, dayOutput, isBusinessDay, ({ date, is_business_day, reasons }, _, ja) => {
      const status = ja ? (is_business_day ? "営業日" : "休業日") : (is_business_day ? "open" : "closed");
      const labels = reasons.map(reason => reason.label).join(ja ? "、" : ", ");
      return (ja ? `${date}は${status}です。` : `${date} is ${status}.`) + (labels ? ` (${labels})` : "");
    }),
  defineTool("add_business_days", "起算日から営業日を加減算します。 Move forward or backward by business days.",
    addInput, addOutput, addBusinessDays, ({ date, days }, { start_date }, ja) =>
      ja ? `${start_date}から${days}営業日の移動先は${date}です。` : `Moving ${days} business days from ${start_date} gives ${date}.`),
  defineTool("count_business_days", "期間内の営業日と休業日を集計します。 Count business and closed days over a date range.",
    countInput, countOutput, countBusinessDays, ({ calendar_days, business_days, closed_days }, _, ja) =>
      ja ? `対象${calendar_days}日のうち、営業日は${business_days}日、休業日は${closed_days}日です。`
        : `Of ${calendar_days} calendar days, ${business_days} are open and ${closed_days} are closed.`),
  defineTool("adjust_payment_date", "支払日を補正します。月を省くと年間一覧を返します。 Adjust a payment date, or omit the month for an annual schedule.",
    paymentInput, paymentOutput, adjustPaymentDate, ({ payments, available_month_count, available_subtotal }, _, ja) => {
      const payment = payments[0];
      if (payments.length === 1 && payment) {
        return ja ? `元の支払日は${payment.original_date}、補正後は${payment.adjusted_date}です。`
          : `Payment date: ${payment.original_date}, adjusted to ${payment.adjusted_date}.`;
      }
      return ja ? `12か月中${available_month_count}か月を取得し、支払日の移動日数の小計は${available_subtotal}日です。`
        : `Payment dates available for ${available_month_count} of 12 months. Net shift for those months: ${available_subtotal} days.`;
    }),
  defineTool("get_bank_business_days", "銀行の月別営業日と指定順位の日付を返します。 List monthly bank business days and look up an ordinal date.",
    bankInput, bankOutput, getBankBusinessDays, ({ business_day_count, nth_business_day }, { year, month }, ja) => {
      const summary = ja ? `${year}年${month}月の銀行営業日は${business_day_count}日です。`
        : `Bank business days in ${year}-${String(month).padStart(2, "0")}: ${business_day_count}.`;
      if (!nth_business_day) return summary;
      return summary + (ja ? ` 指定順位は${nth_business_day}です。` : ` Requested ordinal: ${nth_business_day}.`);
    }),
  defineTool("get_fiscal_calendar", "年度の月別・四半期別営業日と取得済み小計を返します。 Summarize fiscal business days by month and quarter, including available subtotals.",
    fiscalInput, fiscalOutput, getFiscalCalendar, ({ annual_total, available_month_count, available_subtotal }, { fiscal_year }, ja) => {
      if (annual_total !== null) return ja ? `${fiscal_year}年度の営業日は${annual_total}日です。` : `FY ${fiscal_year}: ${annual_total} business days.`;
      return ja ? `${fiscal_year}年度は12か月中${available_month_count}か月を取得し、小計は${available_subtotal}営業日です。年度合計は未確定です。`
        : `FY ${fiscal_year}: ${available_subtotal} business days across ${available_month_count} of 12 months. Annual total unavailable.`;
    }),
];

export function findCalendarTool(name: unknown) {
  return tools.find(({ definition }) => definition.name === name);
}

export function registerCalendarTools(server: McpServer) {
  server.server.registerCapabilities({ tools: {} });
  server.server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: tools.map(tool => tool.definition) }));
  server.server.setRequestHandler(CallToolRequestSchema, ({ params }) => {
    const tool = findCalendarTool(params.name);
    if (!tool) throw new McpError(ErrorCode.InvalidParams, "不明なツールです。 Unknown tool.");
    if (params.task) throw new McpError(ErrorCode.MethodNotFound, "タスク実行には対応していません。 Tasks are unsupported.");
    return tool.call(params.arguments ?? {});
  });
}

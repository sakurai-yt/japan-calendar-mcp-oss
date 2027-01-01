import { fileURLToPath } from "node:url";
import pkg from "../package.json" with { type: "json" };
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const locale = process.argv[2] ?? "ja";
if (!["ja", "en"].includes(locale)) throw new Error("Usage: node examples/client.mjs [ja|en]");
const calls = {
  get_holidays: { year: 2026, month: 9 },
  is_business_day: { date: "2026-05-06" },
  add_business_days: { start_date: "2026-12-22", days: 15, calendar_type: "bank" },
  count_business_days: { start_date: "2026-12-30", end_date: "2027-01-04" },
  adjust_payment_date: { year: 2027, month: 4, day: 25, adjustment: "preceding" },
  get_bank_business_days: { year: 2026, month: 12, ordinal: -1 },
  get_fiscal_calendar: { fiscal_year: 2027 },
};
const client = new Client({ name: "calendar-example", version: "1" });
try {
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(new URL("../dist/stdio.js", import.meta.url))],
  }));
  if (client.getServerVersion()?.version !== pkg.version) throw new Error("Server version mismatch");
  const { tools } = await client.listTools();
  for (const [name, args] of Object.entries(calls)) {
    if (!tools.some(tool => tool.name === name)) throw new Error("Missing tool: " + name);
    const reply = await client.callTool({ name, arguments: { ...args, locale } });
    if (reply.isError) throw new Error(JSON.stringify(reply.structuredContent));
    console.log(name, reply.content[0].text);
  }
} finally {
  await client.close();
}

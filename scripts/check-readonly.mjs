// Run the built server in a Node permission-limited process via npm run check:readonly.
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../dist/index.js";

for (const scope of ["fs.write", "net", "child"]) {
  assert.equal(process.permission.has(scope), false, `Unexpected permission: ${scope}`);
}
const samples = {
  get_holidays: { year: 2028, allow_estimated: true },
  is_business_day: { date: "2026-12-22", custom_rules: { additional_holidays: ["2026-12-22"] } },
  add_business_days: { start_date: "2026-12-22", days: 15 },
  count_business_days: { start_date: "2026-12-22", end_date: "2027-01-15" },
  adjust_payment_date: { year: 2027, day: "last", adjustment: "following" },
  get_bank_business_days: { year: 2026, month: 12, include_dates: true },
  get_fiscal_calendar: { fiscal_year: 2027 },
};
const server = createServer();
const client = new Client({ name: "read-only-check", version: "1" });
try {
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  await client.connect(clientSide);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), Object.keys(samples).sort());
  for (const { name } of tools) {
    const reply = await client.callTool({ name, arguments: samples[name] });
    assert.ok(!reply.isError && reply.structuredContent?.result, name);
  }
  console.log(`Read-only check passed for all ${tools.length} tools.`);
} finally {
  await client.close();
  await server.close();
}

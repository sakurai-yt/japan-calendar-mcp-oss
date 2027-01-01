import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ErrorCode } from "@modelcontextprotocol/sdk/types.js";

const stdioEntry = fileURLToPath(new URL("../dist/stdio.js", import.meta.url));
const httpEntry = fileURLToPath(new URL("../dist/http.js", import.meta.url));
const cases = [
  ["get_holidays", { year: 2026, month: 9 }, { holidays: [
    { date: "2026-09-21" }, { date: "2026-09-22", kind: "citizens" }, { date: "2026-09-23" },
  ] }],
  ["is_business_day", { date: "2026-05-06" }, { is_business_day: false, reasons: [{ code: "substitute" }] }],
  ["add_business_days", { start_date: "2026-12-22", days: 15, calendar_type: "bank" }, { date: "2027-01-15" }],
  ["count_business_days", { start_date: "2026-12-30", end_date: "2027-01-04", calendar_type: "bank" }, { business_days: 2 }],
  ["adjust_payment_date", { year: 2027, month: 4, day: 25, adjustment: "preceding" }, { payments: [{ adjusted_date: "2027-04-23" }] }],
  ["get_bank_business_days", { year: 2026, month: 12 }, { business_day_count: 22, last_business_day: "2026-12-30" }],
  ["get_fiscal_calendar", { fiscal_year: 2027 }, { available_month_count: 9, available_subtotal: 186, annual_total: null }],
];

async function checkClient(t, transport) {
  const client = new Client({ name: "calendar-local-check", version: "1" });
  t.after(() => client.close());
  const errors = [];
  client.onerror = error => errors.push(error.message);
  await client.connect(transport);
  assert.equal(client.getServerVersion()?.name, "japan-calendar-mcp");
  assert.ok(client.getServerCapabilities()?.tools);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), cases.map(([name]) => name).sort());

  const invalid = await client.callTool({ name: "is_business_day", arguments: { date: "2026-02-29" } });
  assert.equal(invalid.isError, true);
  assert.partialDeepStrictEqual(invalid.structuredContent, { code: "INVALID_ARGUMENT", field: "date" });
  await assert.rejects(client.callTool({ name: "unknown_tool", arguments: {} }), { code: ErrorCode.InvalidParams });
  for (const [name, args, expected] of cases) {
    const reply = await client.callTool({ name, arguments: args });
    assert.ok(!reply.isError, name);
    assert.partialDeepStrictEqual(reply.structuredContent.result, expected, name);
  }
  assert.deepEqual(errors, []);
  return client;
}

const stdioTransport = () => new StdioClientTransport({ command: process.execPath, args: [stdioEntry] });

test("stdio: initialize, list, invalid calls, seven results, server crash and reconnect", async t => {
  const transport = stdioTransport();
  const client = await checkClient(t, transport);
  const closed = new Promise(resolve => { client.onclose = resolve; });
  assert.ok(Number.isInteger(transport.pid) && transport.pid > 0);
  process.kill(transport.pid, "SIGKILL");
  await closed;
  await assert.rejects(client.listTools(), /not connected/i);
  await checkClient(t, stdioTransport());
});

async function startHttp(t, port) {
  const child = spawn(process.execPath, [httpEntry, String(port)], { stdio: ["ignore", "ignore", "pipe"] });
  const exited = once(child, "close");
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exited;
  });
  const lines = createInterface({ input: child.stderr });
  try {
    const line = await Promise.race([
      once(lines, "line").then(([value]) => value),
      exited.then(([code, signal]) => { throw new Error(`HTTP server exited before listening: ${code ?? signal}`); }),
    ]);
    assert.match(line, /^Listening on http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    return { child, exited, url: new URL(line.slice("Listening on ".length)) };
  } finally {
    lines.close();
  }
}

async function checkHttpRequests(url) {
  const headers = {
    "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-11-25",
  };
  const list = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  async function post(extraHeaders, body = list) {
    return fetch(url, { method: "POST", headers: { ...headers, ...extraHeaders }, body });
  }
  const notification = await post({}, JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }));
  assert.equal(notification.status, 202);
  assert.equal(await notification.text(), "");
  const get = await fetch(url, { headers: { Accept: "text/event-stream" } });
  assert.equal(get.status, 405);
  assert.equal(get.headers.get("allow"), "POST");
  for (const [extra, expected] of [
    [{ Origin: "https://example.invalid" }, 403],
    [{ Accept: "application/json" }, 406],
    [{ "MCP-Protocol-Version": "invalid" }, 400],
  ]) {
    const response = await post(extra);
    assert.equal(response.status, expected);
    await response.body?.cancel();
  }
  const malformed = await post({}, "{");
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error.code, ErrorCode.ParseError);
  const oversized = await post({}, " ".repeat(65537));
  assert.equal(oversized.status, 413);
  await oversized.body?.cancel();
  const accepted = await post({ Origin: url.origin });
  assert.equal(accepted.status, 200);
  assert.match(accepted.headers.get("content-type"), /^application\/json/);
  assert.equal((await accepted.json()).result.tools.length, 7);
}

test("loopback HTTP: initialize, list, invalid requests, seven results, server crash and reconnect at the same URL", async t => {
  const first = await startHttp(t, 0);
  const transport = new StreamableHTTPClientTransport(first.url);
  const client = await checkClient(t, transport);
  assert.equal(transport.protocolVersion, "2025-11-25");
  assert.equal(transport.sessionId, undefined);
  await checkHttpRequests(first.url);
  assert.ok(first.child.kill("SIGKILL"));
  assert.deepEqual(await first.exited, [null, "SIGKILL"]);
  await assert.rejects(client.listTools(), /fetch failed/i);
  await client.close();
  const restarted = await startHttp(t, first.url.port);
  assert.equal(restarted.url.href, first.url.href);
  await checkClient(t, new StreamableHTTPClientTransport(restarted.url));
});

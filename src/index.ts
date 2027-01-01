import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { holidayMetadata } from "./holidays/index.js";
import { registerCalendarTools } from "./mcp/tools.js";
export { commonOptions } from "./calendar/inputs.js";
export * from "./calendar/index.js";

export function createServer(): McpServer {
  const published = holidayMetadata.officialYears.join("–");
  const verified = holidayMetadata.businessModelBaselineYears.join("–");
  const forecast = holidayMetadata.estimatedYears.join("–");
  const instructions = `公表祝日は${published}年、営業日モデルの制度照合済み期間は${verified}年です。`
    + ` ${forecast}年の予測は明示許可時に利用できます。`
    + ` Published holidays cover ${published}. Business calendar rules are verified for ${verified}.`
    + ` Forecasts for ${forecast} require explicit opt-in.`;
  const server = new McpServer({ name: "japan-calendar-mcp", version: "1.0.0" }, { instructions });
  registerCalendarTools(server);
  return server;
}

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./index.js";

const server = createServer();
await server.connect(new StdioServerTransport());
process.stdin.once("end", () => server.close());

import { createServer as createHttpServer } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./index.js";

const host = "127.0.0.1";
const portArg = process.argv[2] ?? "3000";
if (process.argv.length > 3 || !/^\d{1,5}$/.test(portArg) || Number(portArg) > 65535) {
  console.error("Usage: node dist/http.js [port 0–65535]");
  process.exit(1);
}

const http = createHttpServer(async (req, res) => {
  const origin = new URL(`http://${host}:${req.socket.localPort}`);
  if (req.headers.host !== origin.host || (req.headers.origin !== undefined && req.headers.origin !== origin.origin)) {
    res.writeHead(403).end();
    return;
  }
  if (req.url !== "/mcp") {
    res.writeHead(404).end();
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(405, { Allow: "POST" }).end();
    return;
  }

  // A stateless JSON transport handles exactly one HTTP request.
  const mcp = createServer();
  const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true, maxRequestBodySize: 64 * 1024 });
  res.once("close", () => mcp.close());
  try {
    await mcp.connect(transport);
    await transport.handleRequest(req, res);
  } catch {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "Internal error" } }));
  }
});

http.on("error", (error: NodeJS.ErrnoException) => {
  console.error(`HTTP server failed: ${error.code ?? "unknown error"}`);
  process.exitCode = 1;
});
http.listen(Number(portArg), host, () => {
  const address = http.address();
  if (address && typeof address !== "string") console.error(`Listening on http://${host}:${address.port}/mcp`);
});

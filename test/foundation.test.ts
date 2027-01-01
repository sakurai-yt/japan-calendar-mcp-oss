import { expect, it } from "vitest";
import { commonOptions, createServer } from "../src/index.js";

it("defaults to Japanese and excludes estimates", () => {
  expect(commonOptions.parse({})).toEqual({ locale: "ja", allow_estimated: false });
});

it("accepts explicit English and estimate opt-in", () => {
  const input = { locale: "en", allow_estimated: true };
  expect(commonOptions.parse(input)).toEqual(input);
});

it.each([{ locale: "fr" }, { allow_estimated: "false" }, { allowEstimated: true }])(
  "rejects invalid options %j",
  (input) => {
    expect(commonOptions.safeParse(input).success).toBe(false);
  },
);

it("constructs and closes an offline MCP server", async () => {
  const server = createServer();
  expect(server.isConnected()).toBe(false);
  await server.close();
});

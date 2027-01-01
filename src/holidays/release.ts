import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import { estimatedYear } from "./estimate.js";
import { holidayName } from "./names.js";
import pinned from "./baseline.json" with { type: "json" };

export interface Release { through: number; asOf: string; sha: string; rows: string[][] }
export const baseline: Release = pinned;
const context = new AsyncLocalStorage<Release>();
export const currentRelease = () => context.getStore() ?? baseline;
export function withRelease<T>(release: Release, operation: () => T): T {
  return context.run(release, operation);
}

// The only automatic addition reviewed for this trial is the complete next
// year. Never infer that the year has been published from a forecast alone.
export function nextRows() {
  return estimatedYear(2028)!.map(([date, { label, kind }]) => {
    holidayName(date, label, kind, "en");
    return [date, label, kind];
  });
}

export function validateRelease(value: unknown): Release {
  if (isDeepStrictEqual(value, baseline)) return baseline;
  const r = value as Release;
  if (!r || r.through !== 2028 || typeof r.sha !== "string" || typeof r.asOf !== "string" || !/^[a-f0-9]{64}$/.test(r.sha) || r.sha === baseline.sha ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.asOf) || !Number.isFinite(Date.parse(r.asOf)) ||
      new Date(r.asOf).toISOString().slice(0, 10) !== r.asOf || r.asOf < baseline.asOf ||
      !isDeepStrictEqual(r.rows, nextRows())) throw new Error("Invalid release");
  return { through: 2028, asOf: r.asOf, sha: r.sha, rows: r.rows };
}

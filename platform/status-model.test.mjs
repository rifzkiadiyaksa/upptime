import { test } from "node:test";
import assert from "node:assert/strict";
import {
  collectionDelayed,
  latencyBuckets,
} from "../web/src/lib/status-model.mjs";
const now = Date.parse("2026-12-17T12:15:00Z");
test("freshness expires at twelve minutes even if a cached API says healthy", () => {
  const snapshot = (at) => ({
    monitor: { status: "healthy", lastRun: { completed_at: at } },
  });
  assert.equal(collectionDelayed(snapshot("2026-12-17T12:04:00Z"), now), false);
  assert.equal(collectionDelayed(snapshot("2026-12-17T12:03:00Z"), now), true);
  assert.equal(collectionDelayed(snapshot("2026-12-17T12:17:00Z"), now), true);
  assert.equal(collectionDelayed(null, now), true);
});
test("latency chart preserves time gaps and excludes failures and future measurements", () => {
  const checks = [
    { at: "2026-12-17T12:01:00Z", ms: 100, result: "operational" },
    { at: "2026-12-17T12:03:00Z", ms: 200, result: "operational" },
    { at: "2026-12-17T12:04:00Z", ms: 900, result: "outage" },
    { at: "2026-12-17T12:16:00Z", ms: 900, result: "operational" },
    { at: "2026-12-16T01:00:00Z", ms: 900, result: "operational" },
    { at: "2026-12-17T11:40:00Z", ms: null, result: "unknown" },
  ];
  const result = latencyBuckets(checks, now);
  assert.equal(result.length, 48);
  assert.equal(result.at(-1).ms, 150);
  assert.equal(result.at(-1).count, 2);
  assert.equal(result.at(-2).ms, null);
  assert.equal(result.filter((x) => x.ms !== null).length, 1);
});

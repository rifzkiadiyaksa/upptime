import { test } from "node:test";
import assert from "node:assert/strict";
import {
  historyWindow,
  completeHistory,
} from "./sso/lib/status/history-model.mjs";
const now = Date.parse("2026-12-31T13:17:00Z");
test("24 hours is a true rolling window; longer periods use UTC calendar days across months", () => {
  const w = historyWindow("24h", now);
  assert.equal(Date.parse(w.to) - Date.parse(w.from), 86400000);
  assert.equal(w.count, 24);
  assert.equal(historyWindow("7d", now).from, "2026-12-25T00:00:00.000Z");
  assert.equal(historyWindow("14d", now).count, 14);
  assert.equal(historyWindow("30d", now).from, "2026-12-02T00:00:00.000Z");
  assert.equal(historyWindow(undefined, now).range, "30d");
  assert.equal(historyWindow("60d", now).count, 60);
  assert.equal(historyWindow("60d", now).from, "2026-11-02T00:00:00.000Z");
  assert.equal(historyWindow("90d", now).count, 90);
  assert.equal(historyWindow("90d", now).from, "2026-10-03T00:00:00.000Z");
  assert.throws(() => historyWindow("365d", now), /INVALID_RANGE/);
});
test("missing buckets remain empty and aggregate numeric database counts without mixing services", () => {
  const w = historyWindow("24h", now),
    result = completeHistory(
      w,
      [{ id: "a" }, { id: "b" }],
      [
        {
          service_id: "a",
          slot: 1,
          healthy: "3",
          failed: "1",
          unknown: "2",
          response_sum: "300",
          response_count: "3",
        },
      ],
    );
  assert.equal(result.services[0].buckets.length, 24);
  assert.equal(result.services[0].buckets[0].healthy, 0);
  assert.equal(result.services[0].buckets[1].healthy, 3);
  assert.equal(result.services[0].buckets[1].responseSum, 300);
  assert.equal(result.services[1].buckets[1].healthy, 0);
});

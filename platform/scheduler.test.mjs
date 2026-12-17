import { test } from "node:test";
import assert from "node:assert/strict";
import { needsCollection, scheduledCollectionNeeded } from "./scheduler.mjs";

const now = Date.parse("2026-12-17T05:00:00Z");
const snapshot = (at, status = "healthy") => ({
  monitor: { status, lastRun: { completed_at: at } },
});

test("watchdog skips a fresh primary collection but recovers stalled, invalid or future-dated state", () => {
  assert.equal(needsCollection(snapshot("2026-12-17T04:55:00Z"), now), false);
  for (const value of [
    null,
    {},
    snapshot("bad"),
    snapshot("2026-12-17T04:52:00Z"),
    snapshot("2026-12-17T05:02:00Z"),
    snapshot("2026-12-17T04:59:00Z", "delayed"),
  ]) {
    assert.equal(needsCollection(value, now), true);
  }
});

test("manual and external dispatches never depend on the public watchdog endpoint", async () => {
  let calls = 0;
  for (const event of ["workflow_dispatch", "repository_dispatch", "push"]) {
    assert.equal(
      await scheduledCollectionNeeded(event, {
        fetcher: () => {
          calls++;
          throw Error("Unexpected");
        },
      }),
      true,
    );
  }
  assert.equal(calls, 0);
});

test("scheduled collection proceeds if public API fails; only verified fresh data skips probes", async () => {
  for (const fetcher of [
    async () => {
      throw Error("timeout");
    },
    async () => new Response("", { status: 503 }),
    async () => new Response("invalid"),
    async () => Response.json({}),
  ]) {
    assert.equal(
      await scheduledCollectionNeeded("schedule", { fetcher, now }),
      true,
    );
  }
  assert.equal(
    await scheduledCollectionNeeded("schedule", {
      fetcher: async () => Response.json(snapshot("2026-12-17T04:59:00Z")),
      now,
    }),
    false,
  );
});

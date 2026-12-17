import { probe } from "./probe.mjs";
import { AUDIENCE } from "./sso/lib/status/oidc.mjs";
import { scheduledCollectionNeeded } from "./scheduler.mjs";
if (!(await scheduledCollectionNeeded(process.env.GITHUB_EVENT_NAME))) {
  console.log(
    JSON.stringify({
      event: "monitor_watchdog",
      action: "skipped",
      reason: "primary_collection_fresh",
    }),
  );
  process.exit(0);
}
const origin = "https://sso.rifzki.my.id";
async function retry(operation) {
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await operation();
    } catch (e) {
      last = e;
      if (attempt < 2)
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw last;
}
async function identity() {
  const u = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  u.searchParams.set("audience", AUDIENCE);
  const r = await fetch(u, {
    headers: {
      Authorization: "Bearer " + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error("GitHub workload identity is unavailable.");
  const j = await r.json();
  if (!j.value) throw Error("GitHub workload identity is missing.");
  return j.value;
}
const start = Date.now(),
  token = await retry(identity);
const headers = {
  Authorization: "Bearer " + token,
  "Content-Type": "application/json",
};
const registry = await retry(async () => {
  const r = await fetch(origin + "/api/status/registry", {
    headers,
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error("Service registry unavailable: " + r.status);
  return r.json();
});
if (!Array.isArray(registry.services) || registry.services.length > 50)
  throw Error("Invalid service registry.");
const checks = [];
let index = 0;
await Promise.all(
  Array.from({ length: Math.min(6, registry.services.length) }, async () => {
    while (index < registry.services.length) {
      const service = registry.services[index++];
      checks.push(await probe(service));
    }
  }),
);
const batch = {
  runId: process.env.GITHUB_RUN_ID,
  attempt: Number(process.env.GITHUB_RUN_ATTEMPT || 1),
  cycleAt: new Date(Math.floor(start / 300000) * 300000).toISOString(),
  durationMs: Date.now() - start,
  checks,
};
const outcome = await retry(async () => {
  const fresh = await identity();
  const r = await fetch(origin + "/api/status/ingest", {
    method: "POST",
    headers: { ...headers, Authorization: "Bearer " + fresh },
    body: JSON.stringify(batch),
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw Error("Monitoring results were not stored: " + r.status);
  return r.json();
});
if (outcome.accepted !== undefined && outcome.accepted < checks.length)
  console.warn(
    "Some service settings changed during collection; the next cycle will use the new registry.",
  );
console.log(
  JSON.stringify({
    event: "monitor_complete",
    services: checks.length,
    accepted: outcome.accepted,
    duplicate: outcome.duplicate,
    unavailable: checks.filter((c) => c.result === "outage").length,
    unconfirmed: checks.filter((c) => c.result === "unknown").length,
    durationMs: Date.now() - start,
  }),
);

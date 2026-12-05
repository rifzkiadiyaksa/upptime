import { readFile } from "node:fs/promises";
import { database } from "../lib/db";
const baseline = JSON.parse(
  await readFile("../status-baseline-status.json", "utf8"),
);
const telemetry = JSON.parse(
  await readFile("../status-baseline-telemetry.json", "utf8"),
);
const archive = JSON.parse(
  await readFile("../status-legacy-archive.json", "utf8"),
);
const client = await database().connect();
const text = (value: unknown) =>
  String(value || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#*`]/g, "")
    .slice(0, 8000);
try {
  await client.query("begin");
  await client.query(
    "select pg_advisory_xact_lock(hashtext('rifzki-status-import'))",
  );
  const existing = await client.query(
    "select count(*)::int as n from rifzki_status.services",
  );
  if (existing.rows[0].n)
    throw Error(
      "Import is only allowed before service configuration is created.",
    );
  const map = new Map<string, string>();
  for (const s of baseline.services) {
    const r = await client.query(
      "insert into rifzki_status.services(slug,name,url,group_name) values($1,$2,$3,$4) returning id",
      [s.slug, s.name, "https://" + s.host + "/", s.group],
    );
    map.set(s.slug, r.rows[0].id);
  }
  for (const [slug, host] of [
    ["rifzki-sso", "sso.rifzki.my.id"],
    ["rifzki-account", "account.rifzki.my.id"],
  ]) {
    const r = await client.query(
      "insert into rifzki_status.services(slug,name,url,group_name,description) values($1,$2,$3,'Identity & Access','Rifzki ID service') returning id",
      [slug, host, "https://" + host + "/"],
    );
    map.set(slug, r.rows[0].id);
  }
  const at = new Date(baseline.generatedAt),
    run = "legacy-bootstrap-" + at.toISOString();
  await client.query(
    "insert into rifzki_status.runs(id,cycle_at,completed_at,request_hash,check_count,failure_count,source) values($1,$2,$3,'legacy-snapshot',$4,$5,'legacy-bootstrap')",
    [
      run,
      new Date(Math.floor(+at / 300000) * 300000),
      at,
      baseline.services.length,
      baseline.services.filter((s: any) => s.status === "down").length,
    ],
  );
  let samples = 0;
  for (const s of baseline.services) {
    const id = map.get(s.slug)!;
    await client.query(
      "insert into rifzki_status.state(service_id,status,checked_at,cycle_at,http_status,response_ms,reason) values($1,$2,$3,$4,$5,$6,$7)",
      [
        id,
        s.status === "up"
          ? "operational"
          : s.status === "down"
            ? "outage"
            : "unknown",
        s.lastUpdated,
        new Date(Math.floor(Date.parse(s.lastUpdated) / 300000) * 300000),
        s.http?.code || null,
        s.responseTime || null,
        "Imported from the last verified legacy snapshot.",
      ],
    );
    const unique = new Map<number, any>();
    for (const sample of telemetry[s.slug] || []) {
      const date = Date.parse(sample.at);
      if (Number.isFinite(date) && date <= Date.now() + 60000)
        unique.set(Math.floor(date / 300000) * 300000, sample);
    }
    const daily = new Map<
      string,
      {
        healthy: number;
        failed: number;
        unknown: number;
        sum: number;
        count: number;
      }
    >();
    const raw: any[] = [];
    for (const [cycle, sample] of unique) {
      const day = sample.at.slice(0, 10),
        d = daily.get(day) || {
          healthy: 0,
          failed: 0,
          unknown: 0,
          sum: 0,
          count: 0,
        };
      if (sample.status === "up") d.healthy++;
      else if (sample.status === "down") d.failed++;
      else d.unknown++;
      if (Number.isFinite(sample.ms)) {
        d.sum += sample.ms;
        d.count++;
      }
      daily.set(day, d);
      samples++;
      if (Date.parse(sample.at) > Date.now() - 14 * 86400000)
        raw.push({
          cycle: new Date(cycle).toISOString(),
          at: sample.at,
          result:
            sample.status === "up"
              ? "operational"
              : sample.status === "down"
                ? "outage"
                : "unknown",
          ms: sample.ms ?? null,
        });
    }
    await client.query(
      "insert into rifzki_status.checks(service_id,cycle_at,checked_at,run_id,result,response_ms,reason) select $1,x.cycle,x.at,$2,x.result,x.ms,'legacy-measured-sample' from jsonb_to_recordset($3::jsonb) as x(cycle timestamptz,at timestamptz,result text,ms numeric) on conflict do nothing",
      [id, run, JSON.stringify(raw)],
    );
    await client.query(
      "insert into rifzki_status.daily(service_id,day,healthy,failed,unknown,response_sum,response_count) select $1,x.day,x.healthy,x.failed,x.unknown,x.sum,x.count from jsonb_to_recordset($2::jsonb) as x(day date,healthy int,failed int,unknown int,sum numeric,count int)",
      [id, JSON.stringify([...daily].map(([day, d]) => ({ day, ...d })))],
    );
  }
  const entries = [
    ...new Map(
      archive.map((i: any) => [i.kind + ":" + (i.number || i.id), i]),
    ).values(),
  ] as any[];
  let incidents = 0;
  for (const entry of entries) {
    const serviceIds = (entry.services || [])
      .map((slug: string) => map.get(slug))
      .filter(Boolean);
    if (!serviceIds.length) continue;
    if (entry.kind === "maintenance") {
      await client.query(
        "insert into rifzki_status.maintenance(title,service_ids,starts_at,ends_at,created_by) values($1,$2,$3,$4,$5)",
        [entry.title, serviceIds, entry.start, entry.end, "legacy-import"],
      );
      continue;
    }
    const id = "github-" + entry.number,
      open = entry.state === "open";
    await client.query(
      "insert into rifzki_status.incidents(id,title,description,phase,impact,service_ids,source,auto_service_id,started_at,resolved_at,updated_at,created_by) values($1,$2,$3,$4,'major',$5,$6,$7,$8,$9,$10,'legacy-import')",
      [
        id,
        entry.title,
        "Original report: " + entry.url,
        open ? "investigating" : "resolved",
        serviceIds,
        open ? "automatic" : "legacy",
        open && serviceIds.length === 1 ? serviceIds[0] : null,
        entry.created,
        entry.closed || null,
        entry.updated || entry.created,
      ],
    );
    incidents++;
    for (const u of entry.timeline || [])
      await client.query(
        "insert into rifzki_status.updates(incident_id,phase,message,created_at,author) values($1,$2,$3,$4,'legacy-monitor')",
        [id, u.stage || "investigating", text(u.text), u.at],
      );
  }
  await client.query(
    "insert into rifzki_status.audit(actor,action,entity,entity_id,detail) values('migration','imported','platform','legacy', $1)",
    [JSON.stringify({ services: map.size, incidents, samples })],
  );
  await client.query("commit");
  console.log(
    JSON.stringify({
      imported: true,
      services: map.size,
      incidents,
      samples,
      identityTablesChanged: false,
    }),
  );
} catch (e) {
  await client.query("rollback");
  throw e;
} finally {
  client.release();
  await database().end();
}

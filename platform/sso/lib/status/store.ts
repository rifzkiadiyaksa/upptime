import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { database, query } from "../db";
import {
  transition,
  displayedStatus,
  maintenancePhase,
  serviceInput,
  text,
  integer,
  ids,
  PHASES,
  IMPACTS,
} from "./core.mjs";
import {
  contentInput,
  withoutMessage,
  automaticIncidentContent,
  automaticUpdateContent,
} from "./content.mjs";
type Row = Record<string, any>;
export function serviceRow(r: Row) {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    url: r.url,
    group: r.group_name,
    description: r.description,
    translations: r.translations || {},
    enabled: r.enabled,
    isPublic: r.is_public,
    deletedAt: r.deleted_at ?? null,
    expectedMin: r.expected_min,
    expectedMax: r.expected_max,
    timeoutMs: r.timeout_ms,
    failureThreshold: r.failure_threshold,
    version: r.version,
    status: r.status || "unknown",
    checkedAt: r.checked_at,
    responseMs: r.response_ms,
    httpStatus: r.http_status,
    reason: r.reason || "",
    createdAt: r.created_at,
  };
}
const incidentRow = (r: Row) => ({
  id: r.id,
  title: r.title,
  translations: r.translations || {},
  description: r.description,
  phase: r.phase,
  impact: r.impact,
  serviceIds: r.service_ids,
  source: r.source,
  startedAt: r.started_at,
  resolvedAt: r.resolved_at,
  rootCause: r.root_cause,
  version: r.version,
  updatedAt: r.updated_at,
  updates: r.updates || [],
});
const maintenanceRow = (r: Row) => ({
  id: r.id,
  title: r.title,
  translations: r.translations || {},
  description: r.description,
  serviceIds: r.service_ids,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  cancelled: r.cancelled,
  version: r.version,
  phase: maintenancePhase({
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    cancelled: r.cancelled,
  }),
});
export async function services(includeDeleted = false) {
  return (
    await query<Row>(
      "select s.*,t.status,t.checked_at,t.response_ms,t.http_status,t.reason from rifzki_status.services s left join rifzki_status.state t on t.service_id=s.id where ($1::boolean or s.deleted_at is null) order by s.group_name,s.created_at",
      [includeDeleted],
    )
  ).map(serviceRow);
}
export async function incidents(page = 0, serviceId?: string, admin = false) {
  const where = admin
    ? "true"
    : "(cardinality(i.service_ids)=0 or exists(select 1 from rifzki_status.services s where s.id=any(i.service_ids) and s.is_public))";
  const filter = serviceId ? " and $3::uuid=any(i.service_ids)" : "";
  const params: any[] = [10, page * 10];
  if (serviceId) params.push(serviceId);
  const rows = await query<Row>(
    `select i.*,coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'phase',u.phase,'message',u.message,'translations',u.translations,'at',u.created_at) order by u.created_at desc) from rifzki_status.updates u where u.incident_id=i.id),'[]') as updates,count(*) over() as total from rifzki_status.incidents i where ${where}${filter} order by i.started_at desc,i.id desc limit $1 offset $2`,
    params,
  );
  return {
    items: rows.map(incidentRow),
    total: Number(rows[0]?.total || 0),
    page,
    pageSize: 10,
  };
}
export async function maintenances(admin = false) {
  return (
    await query<Row>(
      `select m.* from rifzki_status.maintenance m where ${admin ? "true" : "exists(select 1 from rifzki_status.services s where s.id=any(m.service_ids) and s.is_public)"} order by m.starts_at desc limit 100`,
    )
  ).map(maintenanceRow);
}
export async function pipeline() {
  const [r] = await query<Row>(
    "select id,completed_at,cycle_at,check_count,failure_count,duration_ms from rifzki_status.runs order by completed_at desc limit 1",
  );
  return {
    scheduler: "cron-job.org",
    collector: "GitHub Actions",
    intervalSeconds: 300,
    lastRun: r || null,
    status:
      r && Date.now() - new Date(r.completed_at).getTime() < 720000
        ? "healthy"
        : "delayed",
    source: "Rifzki ID",
    retention: { rawDays: 14, dailyDays: 365 },
  };
}
export async function publicSnapshot() {
  const [all, active, maintenance, monitor, daily] = await Promise.all([
    services(),
    query<Row>(
      "select i.*,coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'phase',u.phase,'message',u.message,'translations',u.translations,'at',u.created_at) order by u.created_at desc) from rifzki_status.updates u where u.incident_id=i.id),'[]') as updates from rifzki_status.incidents i where i.phase<>'resolved' order by i.started_at desc limit 100",
    ),
    maintenances(),
    pipeline(),
    query<Row>(
      "select d.*,d.day::text as day from rifzki_status.daily d join rifzki_status.services s on s.id=d.service_id where s.is_public and d.day>=current_date-89 order by d.day",
    ),
  ]);
  const visible = new Set(all.filter((s) => s.isPublic).map((s) => s.id));
  const current = active
    .filter(
      (i) =>
        !i.service_ids.length ||
        i.service_ids.some((id: string) => visible.has(id)),
    )
    .map(incidentRow);
  return {
    generatedAt: new Date().toISOString(),
    services: all
      .filter((s) => s.isPublic)
      .map((s) => ({
        ...s,
        status: displayedStatus(s, Date.now(), maintenance, current),
        daily: daily
          .filter((d) => d.service_id === s.id)
          .map((d) => ({
            date: String(
              d.day instanceof Date ? d.day.toISOString().slice(0, 10) : d.day,
            ),
            healthy: d.healthy,
            failed: d.failed,
            degraded: d.degraded,
            planned: d.planned,
            unknown: d.unknown,
            responseSum: d.response_sum,
            responseCount: d.response_count,
          })),
      })),
    incidents: current,
    maintenance,
    monitor,
  };
}
export async function serviceDetail(id: string) {
  const [snapshot, checks, history] = await Promise.all([
    publicSnapshot(),
    query<Row>(
      "select checked_at as at,response_ms as ms,result,reason from rifzki_status.checks where service_id=$1 and checked_at>now()-interval '24 hours' order by checked_at limit 500",
      [id],
    ),
    incidents(0, id),
  ]);
  const service = snapshot.services.find((s) => s.id === id);
  if (!service) return null;
  return {
    service,
    checks,
    incidents: history.items,
    maintenance: snapshot.maintenance.filter((m) => m.serviceIds.includes(id)),
    monitor: snapshot.monitor,
  };
}
export async function audit(
  actor: string,
  action: string,
  entity: string,
  id: string,
  detail: Row = {},
  client: any = database(),
) {
  await client.query(
    "insert into rifzki_status.audit(actor,action,entity,entity_id,detail) values($1,$2,$3,$4,$5)",
    [actor, action, entity, id, JSON.stringify(detail)],
  );
}
export async function adminData(resource: string) {
  if (resource === "services") return { items: await services(true) };
  if (resource === "incidents") return incidents(0, undefined, true);
  if (resource === "maintenance") return { items: await maintenances(true) };
  if (resource === "pipeline")
    return {
      ...(await pipeline()),
      runs: await query(
        "select id,cycle_at,completed_at,check_count,failure_count,duration_ms from rifzki_status.runs order by completed_at desc limit 40",
      ),
    };
  if (resource === "audit")
    return {
      items: await query(
        "select * from rifzki_status.audit order by created_at desc limit 100",
      ),
    };
  throw Error("Unknown resource.");
}
export async function mutate(
  actor: string,
  resource: string,
  id: string | undefined,
  body: Row,
) {
  const translated = contentInput(body.translations, resource);
  if (translated) body = { ...body, ...translated["en-US"] };
  const client = await database().connect();
  try {
    await client.query("begin");
    await client.query("set local lock_timeout='5s'");
    await client.query(
      "select pg_advisory_xact_lock(hashtext('rifzki-status-config'))",
    );
    if (resource === "services" && !id && body.operation !== undefined) {
      const { operation, targets } = body;
      if (
        !["delete", "restore", "pause", "resume", "publish", "hide"].includes(
          operation,
        ) ||
        !Array.isArray(targets) ||
        !targets.length ||
        targets.length > 100 ||
        targets.some(
          (v: Row) =>
            !v ||
            !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v.id) ||
            !Number.isSafeInteger(v.version),
        )
      )
        throw Error("Invalid service selection.");
      const keys = ids(targets.map((v: Row) => v.id));
      if (keys.length !== targets.length)
        throw Error("Invalid service selection.");
      const before = (
        await client.query(
          "select * from rifzki_status.services where id=any($1::uuid[]) order by id for update",
          [keys],
        )
      ).rows;
      if (
        before.length !== targets.length ||
        before.some(
          (s: Row) =>
            s.version !== targets.find((v: Row) => v.id === s.id)?.version ||
            Boolean(s.deleted_at) !== (operation === "restore"),
        )
      )
        throw Error("CONFLICT");
      if (operation === "resume") {
        const active = await client.query(
          "select count(*)::int n from rifzki_status.services where enabled or id=any($1::uuid[])",
          [keys],
        );
        if (active.rows[0].n > 50)
          throw Error("The free-tier service limit is 50.");
      }
      const changed = (
        await client.query(
          "update rifzki_status.services set enabled=case when $2 in ('pause','delete','restore') then false when $2='resume' then true else enabled end, is_public=case when $2 in ('hide','delete','restore') then false when $2='publish' then true else is_public end, deleted_at=case when $2='delete' then now() else null end, updated_at=now(), version=version+1 where id=any($1::uuid[]) returning *",
          [keys, operation],
        )
      ).rows;
      const reset = before
        .filter(
          (s: Row) =>
            operation === "delete" ||
            s.enabled !== changed.find((v: Row) => v.id === s.id)?.enabled,
        )
        .map((s: Row) => s.id);
      if (reset.length)
        await client.query(
          "delete from rifzki_status.state where service_id=any($1::uuid[])",
          [reset],
        );
      await client.query(
        "insert into rifzki_status.audit(actor,action,entity,entity_id,detail) select $1,$2,'services',item->>'id',item from jsonb_array_elements($3::jsonb) item",
        [
          actor,
          operation,
          JSON.stringify(
            changed.map((s: Row) => ({
              id: s.id,
              name: s.name,
              version: s.version,
              enabled: s.enabled,
              isPublic: s.is_public,
              deletedAt: s.deleted_at,
            })),
          ),
        ],
      );
      await client.query("commit");
      return { changed: changed.length };
    }
    let saved: Row;
    if (resource === "services") {
      const b = serviceInput(body);
      const values = [
        b.slug,
        b.name,
        b.url,
        b.group,
        b.description,
        b.enabled,
        b.isPublic,
        b.expectedMin,
        b.expectedMax,
        b.timeoutMs,
        b.failureThreshold,
      ];
      if (b.enabled) {
        const active = await client.query(
          "select count(*)::int as n from rifzki_status.services where enabled and ($1::uuid is null or id<>$1)",
          [id || null],
        );
        if (active.rows[0].n >= 50)
          throw Error("The free-tier service limit is 50.");
      }
      if (!id) {
        const r = await client.query(
          "insert into rifzki_status.services(slug,name,url,group_name,description,enabled,is_public,expected_min,expected_max,timeout_ms,failure_threshold) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *",
          values,
        );
        saved = serviceRow(r.rows[0]);
      } else {
        const before = (
          await client.query(
            "select * from rifzki_status.services where id=$1 for update",
            [id],
          )
        ).rows[0];
        const r = await client.query(
          "update rifzki_status.services set slug=$1,name=$2,url=$3,group_name=$4,description=$5,enabled=$6,is_public=$7,expected_min=$8,expected_max=$9,timeout_ms=$10,failure_threshold=$11,version=version+1,updated_at=now() where id=$12 and version=$13 and deleted_at is null returning *",
          [...values, id, integer(body.version, 1, 2147483647)],
        );
        if (!r.rows.length) throw Error("CONFLICT");
        saved = serviceRow(r.rows[0]);
        if (
          before &&
          (before.url !== b.url ||
            before.expected_min !== b.expectedMin ||
            before.expected_max !== b.expectedMax ||
            before.enabled !== b.enabled)
        )
          await client.query(
            "delete from rifzki_status.state where service_id=$1",
            [id],
          );
      }
    } else if (resource === "incidents") {
      const serviceIds = ids(body.serviceIds);
      await validServices(client, serviceIds);
      const phase = String(body.phase || "investigating"),
        impact = String(body.impact || "minor");
      if (!PHASES.includes(phase) || !IMPACTS.includes(impact))
        throw Error("Invalid incident state.");
      const values = [
        text(body.title, 180),
        String(body.description || "").slice(0, 4000),
        phase,
        impact,
        serviceIds,
        String(body.rootCause || "").slice(0, 8000),
      ];
      if (!id) {
        const r = await client.query(
          "insert into rifzki_status.incidents(title,description,phase,impact,service_ids,root_cause,created_by,resolved_at) values($1,$2,$3,$4,$5,$6,$7,case when $3='resolved' then now() else null end) returning *",
          [...values, actor],
        );
        saved = incidentRow(r.rows[0]);
      } else {
        const [existing] = (
          await client.query(
            "select * from rifzki_status.incidents where id=$1 for update",
            [id],
          )
        ).rows;
        if (existing?.source === "automatic" && phase === "resolved") {
          const [state] = (
            await client.query(
              "select status from rifzki_status.state where service_id=$1",
              [existing.auto_service_id],
            )
          ).rows;
          if (state?.status !== "operational")
            throw Error("Automatic incidents resolve after verified recovery.");
        }
        const r = await client.query(
          "update rifzki_status.incidents set title=$1,description=$2,phase=$3,impact=$4,service_ids=$5,root_cause=$6,version=version+1,updated_at=now(),resolved_at=case when $3='resolved' then coalesce(resolved_at,now()) else null end where id=$7 and version=$8 returning *",
          [...values, id, integer(body.version, 1, 2147483647)],
        );
        if (!r.rows.length) throw Error("CONFLICT");
        saved = incidentRow(r.rows[0]);
      }
      if (body.message)
        await client.query(
          "insert into rifzki_status.updates(incident_id,phase,message,author,translations) values($1,$2,$3,$4,$5::jsonb)",
          [
            saved.id,
            phase,
            text(body.message, 4000),
            actor,
            JSON.stringify(
              translated
                ? Object.fromEntries(
                    Object.entries(translated).map(
                      ([locale, fields]: [string, any]) => [
                        locale,
                        { message: fields.message },
                      ],
                    ),
                  )
                : {},
            ),
          ],
        );
    } else if (resource === "maintenance") {
      const serviceIds = ids(body.serviceIds);
      await validServices(client, serviceIds);
      const start = new Date(body.startsAt),
        end = new Date(body.endsAt);
      if (
        !Number.isFinite(+start) ||
        !Number.isFinite(+end) ||
        +end <= +start ||
        +end - +start > 30 * 86400000
      )
        throw Error("Choose a valid maintenance window of at most 30 days.");
      const values = [
        text(body.title, 180),
        String(body.description || "").slice(0, 4000),
        serviceIds,
        start.toISOString(),
        end.toISOString(),
        body.cancelled === true,
      ];
      if (!id) {
        const r = await client.query(
          "insert into rifzki_status.maintenance(title,description,service_ids,starts_at,ends_at,cancelled,created_by) values($1,$2,$3,$4,$5,$6,$7) returning *",
          [...values, actor],
        );
        saved = maintenanceRow(r.rows[0]);
      } else {
        const r = await client.query(
          "update rifzki_status.maintenance set title=$1,description=$2,service_ids=$3,starts_at=$4,ends_at=$5,cancelled=$6,version=version+1,updated_at=now() where id=$7 and version=$8 returning *",
          [...values, id, integer(body.version, 1, 2147483647)],
        );
        if (!r.rows.length) throw Error("CONFLICT");
        saved = maintenanceRow(r.rows[0]);
      }
    } else throw Error("Unknown resource.");
    if (translated) {
      const table = {
        services: "services",
        incidents: "incidents",
        maintenance: "maintenance",
      }[resource];
      if (!table) throw Error("Unknown resource.");
      const translations =
        resource === "incidents" ? withoutMessage(translated) : translated;
      await client.query(
        `update rifzki_status.${table} set translations=$1::jsonb where id=$2`,
        [JSON.stringify(translations), saved.id],
      );
      saved.translations = translations;
    }
    await audit(
      actor,
      id ? "updated" : "created",
      resource,
      saved.id,
      { version: saved.version, record: saved },
      client,
    );
    await client.query("commit");
    return saved;
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}
async function validServices(client: any, values: string[]) {
  const r = await client.query(
    "select count(*)::int as n from rifzki_status.services where id=any($1::uuid[])",
    [values],
  );
  if (r.rows[0].n !== values.length)
    throw Error("An affected service no longer exists.");
}
export async function ingest(body: Row, identity: Row) {
  if (
    String(body.runId) !== String(identity.run_id) ||
    !Array.isArray(body.checks) ||
    body.checks.length > 50
  )
    throw Error("Invalid monitoring batch.");
  const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex"),
    runId = String(body.runId) + ":" + integer(body.attempt || 1, 1, 1000);
  const client = await database().connect();
  try {
    await client.query("begin");
    await client.query("set local lock_timeout='5s'");
    await client.query(
      "select pg_advisory_xact_lock(hashtext('rifzki-status-ingest'))",
    );
    const old = await client.query(
      "select request_hash from rifzki_status.runs where id=$1",
      [runId],
    );
    if (old.rows.length) {
      if (old.rows[0].request_hash !== hash)
        throw Error("Batch replay mismatch.");
      await client.query("rollback");
      return { ok: true, duplicate: true };
    }
    const cycle = new Date(body.cycleAt);
    if (
      !Number.isFinite(+cycle) ||
      Date.now() - +cycle > 15 * 60000 ||
      +cycle > Date.now() + 60000 ||
      +cycle % 300000 !== 0
    )
      throw Error("Invalid monitoring interval.");
    const services = (
      await client.query(
        "select * from rifzki_status.services where enabled order by id",
      )
    ).rows;
    const failures = body.checks.filter(
      (c: Row) => c.result !== "operational",
    ).length;
    await client.query(
      "insert into rifzki_status.runs(id,cycle_at,request_hash,check_count,failure_count,duration_ms) values($1,$2,$3,$4,$5,$6)",
      [
        runId,
        cycle,
        hash,
        body.checks.length,
        failures,
        integer(body.durationMs || 0, 0, 720000),
      ],
    );
    let accepted = 0;
    for (const check of body.checks) {
      const service = services.find((s: Row) => s.id === check.serviceId);
      if (!service || service.version !== check.version) continue;
      if (!["operational", "outage", "unknown"].includes(check.result))
        throw Error("Invalid check result.");
      const at = new Date(check.checkedAt);
      if (!Number.isFinite(+at) || Math.abs(+at - Date.now()) > 15 * 60000)
        throw Error("Invalid check timestamp.");
      const ms = check.responseMs === null ? null : Number(check.responseMs);
      if (ms !== null && (!Number.isFinite(ms) || ms < 0 || ms > 120000))
        throw Error("Invalid response duration.");
      const status =
        check.httpStatus === null ? null : integer(check.httpStatus, 100, 599);
      if (
        check.result === "operational" &&
        (status === null ||
          status < service.expected_min ||
          status > service.expected_max)
      )
        throw Error("HTTP result does not match monitor policy.");
      const reason = String(check.reason || "").slice(0, 240);
      const planned =
        (
          await client.query(
            "select id from rifzki_status.maintenance where not cancelled and $1=any(service_ids) and starts_at<=$2 and ends_at>$2 limit 1",
            [service.id, at],
          )
        ).rows.length > 0;
      const inserted = await client.query(
        "insert into rifzki_status.checks(service_id,cycle_at,checked_at,run_id,result,http_status,response_ms,reason,planned) values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing returning service_id",
        [
          service.id,
          cycle,
          at,
          runId,
          check.result,
          status,
          ms,
          reason,
          planned,
        ],
      );
      if (!inserted.rows.length) continue;
      accepted++;
      const previous =
        (
          await client.query(
            "select * from rifzki_status.state where service_id=$1 for update",
            [service.id],
          )
        ).rows[0] || {};
      const next = transition(
        previous,
        check.result,
        service.failure_threshold,
      );
      await client.query(
        "insert into rifzki_status.state(service_id,status,failures,successes,checked_at,cycle_at,http_status,response_ms,reason) values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict(service_id) do update set status=excluded.status,failures=excluded.failures,successes=excluded.successes,checked_at=excluded.checked_at,cycle_at=excluded.cycle_at,http_status=excluded.http_status,response_ms=excluded.response_ms,reason=excluded.reason where rifzki_status.state.cycle_at is null or excluded.cycle_at>rifzki_status.state.cycle_at",
        [
          service.id,
          next.status,
          next.failures,
          next.successes,
          at,
          cycle,
          status,
          ms,
          reason,
        ],
      );
      await client.query(
        "insert into rifzki_status.daily(service_id,day,healthy,failed,degraded,planned,unknown,response_sum,response_count) values($1,($2::timestamptz at time zone 'UTC')::date,$3,$4,0,$5,$6,$7,$8) on conflict(service_id,day) do update set healthy=rifzki_status.daily.healthy+excluded.healthy,failed=rifzki_status.daily.failed+excluded.failed,planned=rifzki_status.daily.planned+excluded.planned,unknown=rifzki_status.daily.unknown+excluded.unknown,response_sum=rifzki_status.daily.response_sum+excluded.response_sum,response_count=rifzki_status.daily.response_count+excluded.response_count",
        [
          service.id,
          at,
          !planned && check.result === "operational" ? 1 : 0,
          !planned && check.result === "outage" ? 1 : 0,
          planned ? 1 : 0,
          !planned && check.result === "unknown" ? 1 : 0,
          ms || 0,
          ms === null ? 0 : 1,
        ],
      );
      if (previous.cycle_at && +new Date(previous.cycle_at) >= +cycle) continue;
      if (next.status === "outage" && !planned) {
        const incident = await client.query(
          "insert into rifzki_status.incidents(title,description,impact,service_ids,source,auto_service_id,started_at,translations) values($1,$2,'major',$3,'automatic',$4,$5,$6::jsonb) on conflict(auto_service_id) where source='automatic' and phase<>'resolved' do nothing returning id",
          [
            service.name + " is unavailable",
            "Monitoring detected " +
              service.failure_threshold +
              " consecutive failed checks. " +
              reason,
            [service.id],
            service.id,
            at,
            JSON.stringify(
              automaticIncidentContent(
                service.name,
                service.failure_threshold,
                reason,
              ),
            ),
          ],
        );
        if (incident.rows[0])
          await client.query(
            "insert into rifzki_status.updates(incident_id,phase,message,author,translations) values($1,'investigating',$2,'monitor',$3::jsonb)",
            [
              incident.rows[0].id,
              "Repeated monitoring failures confirmed. Investigation is required.",
              JSON.stringify(automaticUpdateContent()),
            ],
          );
      }
      if (next.status === "operational") {
        const recovered = await client.query(
          "update rifzki_status.incidents set phase='resolved',resolved_at=$2,updated_at=$2,version=version+1 where auto_service_id=$1 and source='automatic' and phase<>'resolved' returning id",
          [service.id, at],
        );
        for (const incident of recovered.rows)
          await client.query(
            "insert into rifzki_status.updates(incident_id,phase,message,author,translations) values($1,'resolved','The latest check confirms the service has recovered.','monitor',$2::jsonb)",
            [incident.id, JSON.stringify(automaticUpdateContent(true))],
          );
      }
    }
    if (accepted !== body.checks.length)
      await audit(
        "monitor",
        "partial-batch",
        "runs",
        runId,
        { accepted, submitted: body.checks.length },
        client,
      );
    if (new Date().getUTCMinutes() < 5) {
      await client.query(
        "delete from rifzki_status.checks where checked_at<now()-interval '14 days'",
      );
      await client.query(
        "delete from rifzki_status.daily where day<current_date-365",
      );
      await client.query(
        "delete from rifzki_status.runs where completed_at<now()-interval '30 days' and not exists(select 1 from rifzki_status.checks where run_id=rifzki_status.runs.id)",
      );
    }
    await client.query("commit");
    return { ok: true, accepted, duplicate: false };
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

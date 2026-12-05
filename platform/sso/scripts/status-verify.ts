import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database, query } from "../lib/db";
import { mutate, ingest, incidents, publicSnapshot } from "../lib/status/store";
const suffix = randomUUID(),
  prefix = "qa-" + suffix,
  actor = "status-integration-test";
let serviceId: string | undefined;
try {
  const [role] = await query<{ current_user: string }>("select current_user");
  assert.equal(role.current_user, "rifzki_identity_app");
  const service = await mutate(actor, "services", undefined, {
    name: "Private status verification",
    slug: prefix,
    url: "https://example.com/status-test/" + suffix,
    group: "Verification",
    isPublic: false,
  });
  serviceId = service.id;
  await assert.rejects(
    () =>
      mutate(actor, "services", service.id, {
        ...service,
        version: 999,
        name: "Invalid stale edit",
      }),
    /CONFLICT/,
  );
  const cycle = Math.floor(Date.now() / 300000) * 300000;
  let last: any;
  for (let i = 0; i < 3; i++) {
    const result = i < 2 ? "outage" : "operational",
      at = new Date(cycle - (2 - i) * 300000).toISOString();
    const body = {
      runId: prefix + "-" + i,
      attempt: 1,
      cycleAt: at,
      durationMs: 100,
      checks: [
        {
          serviceId: service.id,
          version: service.version,
          checkedAt: at,
          result,
          httpStatus: i < 2 ? 503 : 200,
          responseMs: i < 2 ? null : 123,
          reason: i < 2 ? "http_503" : "",
        },
      ],
    };
    const stored = await ingest(body, { run_id: body.runId });
    assert.equal(stored.accepted, 1);
    assert.equal((await ingest(body, { run_id: body.runId })).duplicate, true);
    last = body;
    const [state] = await query<{ status: string }>(
      "select status from rifzki_status.state where service_id=$1",
      [service.id],
    );
    assert.equal(state.status, ["degraded", "outage", "operational"][i]);
  }
  await assert.rejects(
    () => ingest({ ...last, durationMs: 200 }, { run_id: last.runId }),
    /replay mismatch/,
  );
  const history = await incidents(0, service.id, true);
  assert.equal(history.items.length, 1);
  assert.equal(history.items[0].phase, "resolved");
  assert.equal(history.items[0].updates.length, 2);
  const [count] = await query<{ n: number }>(
    "select count(*)::int as n from rifzki_status.checks where service_id=$1",
    [service.id],
  );
  assert.equal(count.n, 3);
  const snapshot = await publicSnapshot();
  assert.ok(!snapshot.services.some((s) => s.id === service.id));
  assert.ok(!snapshot.incidents.some((i) => i.serviceIds.includes(service.id)));
  const start = new Date(Date.now() + 3600000).toISOString(),
    end = new Date(Date.now() + 7200000).toISOString();
  const maintenance = await mutate(actor, "maintenance", undefined, {
    title: "Private maintenance test",
    serviceIds: [service.id],
    startsAt: start,
    endsAt: end,
  });
  assert.equal(maintenance.phase, "scheduled");
  await assert.rejects(
    () =>
      mutate(actor, "maintenance", maintenance.id, {
        ...maintenance,
        endsAt: start,
        version: maintenance.version,
      }),
    /valid maintenance/,
  );
  assert.ok(
    !(await publicSnapshot()).maintenance.some((m) => m.id === maintenance.id),
  );
  console.log(
    JSON.stringify({
      verified: true,
      checks: 3,
      replayProtected: true,
      conflictProtected: true,
      autoIncidentResolved: true,
      privateDataExcluded: true,
      existingDatabase: true,
    }),
  );
} finally {
  if (serviceId) {
    const client = await database().connect();
    try {
      await client.query("begin");
      const incidentIds = (
        await client.query(
          "select id from rifzki_status.incidents where $1=any(service_ids)",
          [serviceId],
        )
      ).rows.map((r) => r.id);
      await client.query(
        "delete from rifzki_status.updates where incident_id=any($1::text[])",
        [incidentIds],
      );
      await client.query(
        "delete from rifzki_status.incidents where id=any($1::text[])",
        [incidentIds],
      );
      await client.query(
        "delete from rifzki_status.maintenance where $1=any(service_ids)",
        [serviceId],
      );
      await client.query(
        "delete from rifzki_status.checks where service_id=$1",
        [serviceId],
      );
      await client.query(
        "delete from rifzki_status.daily where service_id=$1",
        [serviceId],
      );
      await client.query(
        "delete from rifzki_status.state where service_id=$1",
        [serviceId],
      );
      await client.query(
        "delete from rifzki_status.audit where actor=$1 or entity_id=$2",
        [actor, serviceId],
      );
      await client.query("delete from rifzki_status.services where id=$1", [
        serviceId,
      ]);
      for (let i = 0; i < 3; i++)
        await client.query("delete from rifzki_status.runs where id=$1", [
          prefix + "-" + i + ":1",
        ]);
      await client.query("commit");
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  }
  await database().end();
}

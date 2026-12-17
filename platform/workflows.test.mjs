import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { parse } from "yaml";
test("external primary and recovery watchdog share one serialized collector without legacy monitoring or source-write privileges", async () => {
  const workflow = parse(
    await readFile(".github/workflows/monitor.yml", "utf8"),
  );
  assert.equal(workflow.name, "Uptime CI");
  assert.deepEqual(workflow.on.schedule, [{ cron: "7,22,37,52 * * * *" }]);
  assert.equal(workflow.concurrency["cancel-in-progress"], false);
  assert.equal(workflow.jobs.monitor.permissions["id-token"], "write");
  assert.equal(workflow.permissions.contents, "read");
  assert.match(JSON.stringify(workflow), /node platform\/monitor.mjs/);
  const collector = await readFile("platform/monitor.mjs", "utf8");
  assert.ok(
    collector.indexOf(
      "scheduledCollectionNeeded(process.env.GITHUB_EVENT_NAME)",
    ) < collector.indexOf("token = await retry(identity)"),
  );
  assert.doesNotMatch(
    JSON.stringify(workflow),
    /uptime-monitor|GH_PAT|SECRETS_CONTEXT/,
  );
});
test("releases are independent of monitoring and never triggered for each check", async () => {
  const workflow = parse(await readFile(".github/workflows/site.yml", "utf8"));
  assert.equal(workflow.on.schedule, undefined);
  assert.equal(workflow.on.workflow_run, undefined);
  assert.doesNotMatch(
    JSON.stringify(workflow),
    /RADAR_API_TOKEN|freshness.mjs/,
  );
  const build = await readFile("platform/build.mjs", "utf8");
  assert.doesNotMatch(
    build,
    /collectIntelligence|inspectEndpoint|await fetch\(/,
  );
});
test("legacy Upptime generators have no automatic triggers", async () => {
  for (const file of [
    "graphs.yml",
    "response-time.yml",
    "summary.yml",
    "updates.yml",
    "setup.yml",
  ]) {
    const workflow = parse(await readFile(".github/workflows/" + file, "utf8"));
    assert.deepEqual(Object.keys(workflow.on), ["workflow_dispatch"], file);
  }
});
test("the admin API requires the native SSO session and CSRF, and does not create users or accept an email header", async () => {
  const source = await readFile(
    "platform/sso/app/api/status/[...path]/route.ts",
    "utf8",
  );
  assert.match(source, /centralSession\(request.headers\)/);
  assert.match(source, /requireMutation\(request,\s*session.session.token\)/);
  assert.match(source, /allowedAdmin/);
  assert.doesNotMatch(source, /x-user-email|createUser|signUp|service_role/);
});

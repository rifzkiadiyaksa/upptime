import { test } from "node:test";
import assert from "node:assert/strict";
import {
  transition,
  displayedStatus,
  serviceInput,
  maintenancePhase,
  allowedAdmin,
} from "./sso/lib/status/core.mjs";
import { validateClaims, AUDIENCE } from "./sso/lib/status/oidc.mjs";
test("a single failure degrades; repeated failures open an outage; verified recovery resets the streak", () => {
  let state = transition({}, "outage", 2);
  assert.equal(state.status, "degraded");
  state = transition(state, "outage", 2);
  assert.equal(state.status, "outage");
  state = transition(state, "operational", 2);
  assert.equal(state.status, "operational");
  assert.equal(state.failures, 0);
});
test("expired and future data never becomes a healthy service or planned maintenance", () => {
  const now = Date.now();
  for (const checkedAt of [
    new Date(now - 13 * 60000).toISOString(),
    new Date(now + 120000).toISOString(),
    null,
    "not-a-date",
  ])
    assert.equal(
      displayedStatus(
        { id: "a", enabled: true, status: "operational", checkedAt },
        now,
        [
          {
            serviceIds: ["a"],
            startsAt: new Date(now - 1000).toISOString(),
            endsAt: new Date(now + 10000).toISOString(),
          },
        ],
      ),
      "unknown",
    );
});
test("active maintenance is distinct from an outage and cancellation restores the measured state", () => {
  const now = Date.now(),
    s = {
      id: "a",
      enabled: true,
      status: "outage",
      checkedAt: new Date(now).toISOString(),
    },
    m = {
      serviceIds: ["a"],
      startsAt: new Date(now - 1000).toISOString(),
      endsAt: new Date(now + 10000).toISOString(),
    };
  assert.equal(displayedStatus(s, now, [m]), "maintenance");
  assert.equal(displayedStatus(s, now, [{ ...m, cancelled: true }]), "outage");
  assert.equal(maintenancePhase({ ...m, cancelled: true }, now), "cancelled");
});
test("service URL validation rejects private targets, credentials, invalid status policies and non-HTTPS", () => {
  for (const url of [
    "http://example.com",
    "https://127.0.0.1",
    "https://10.0.0.4",
    "https://user:pass@example.com",
    "https://192.168.1.1",
    "https://service.internal",
    "https://[::1]",
    "https://example.com:8443",
  ])
    assert.throws(() => serviceInput({ name: "test", url }));
  assert.throws(() =>
    serviceInput({
      name: "test",
      url: "https://example.com",
      expectedMin: 400,
      expectedMax: 200,
    }),
  );
  assert.equal(
    serviceInput({ name: "Example", url: "https://example.com" })
      .failureThreshold,
    2,
  );
});
test("GitHub identity is pinned to repository, owner, default branch, workflow, audience and validity", () => {
  const now = Math.floor(Date.now() / 1000),
    claims = {
      iss: "https://token.actions.githubusercontent.com",
      aud: AUDIENCE,
      repository_id: "567622455",
      repository_owner_id: "29408949",
      repository: "rifzkiadiyaksa/upptime",
      ref: "refs/heads/master",
      workflow_ref:
        "rifzkiadiyaksa/upptime/.github/workflows/monitor.yml@refs/heads/master",
      event_name: "workflow_dispatch",
      run_id: "1234",
      jti: "sample",
      iat: now,
      exp: now + 600,
    };
  assert.equal(validateClaims(claims, now), claims);
  for (const bad of [
    { aud: "other" },
    { ref: "refs/pull/3/merge" },
    { repository_id: "123" },
    { repository_owner_id: "123" },
    {
      workflow_ref:
        "rifzkiadiyaksa/upptime/.github/workflows/evil.yml@refs/heads/master",
    },
    { exp: now - 60 },
    { iat: now + 120 },
    { event_name: "pull_request" },
  ])
    assert.throws(() => validateClaims({ ...claims, ...bad }, now));
});

test("admin access requires the verified existing owner identity and current administrator role", () => {
  const owner = {
    email: "rifzki@team.rifzki.my.id",
    emailVerified: true,
    role: "superadmin",
    banned: false,
  };
  assert.equal(allowedAdmin(owner), true);
  for (const override of [
    { emailVerified: false },
    { email: "other@example.com" },
    { role: "user" },
    { banned: true },
  ])
    assert.equal(allowedAdmin({ ...owner, ...override }), false);
  assert.equal(allowedAdmin(null), false);
});

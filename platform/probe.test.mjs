import { test } from "node:test";
import assert from "node:assert/strict";
import { publicAddress, probe } from "./probe.mjs";
const service = {
  id: "one",
  url: "https://example.com",
  version: 1,
  timeoutMs: 5000,
  expectedMin: 200,
  expectedMax: 399,
};
test("DNS answers block loopback, private, link-local, carrier NAT, metadata, multicast and IPv6 mapping", () => {
  for (const ip of [
    "127.0.0.1",
    "10.2.3.4",
    "172.16.2.3",
    "192.168.2.1",
    "169.254.169.254",
    "100.64.0.1",
    "224.0.0.1",
    "::1",
    "::ffff:127.0.0.1",
    "fe80::1",
    "fc00::1",
    "2001:db8::1",
  ])
    assert.equal(publicAddress(ip), false, ip);
  assert.equal(publicAddress("1.1.1.1"), true);
  assert.equal(publicAddress("2606:4700:4700::1111"), true);
});
test("a blocked or throttled probe reports unknown, never a verified outage or healthy status", async () => {
  const r = await probe(service, {
    request: async () => ({ status: 429 }),
    sleep: async () => {},
  });
  assert.equal(r.result, "unknown");
  assert.equal(r.reason, "probe_rate_limited");
  assert.equal(r.responseMs, null);
});
test("redirects are revalidated before following them", async () => {
  let calls = 0;
  const r = await probe(service, {
    request: async () => {
      calls++;
      return { status: 302, location: "https://127.0.0.1/" };
    },
    sleep: async () => {},
  });
  assert.notEqual(r.result, "operational");
  assert.equal(calls, 2);
});
test("a transient upstream failure retries once without generating another monitoring sample", async () => {
  let calls = 0;
  const r = await probe(service, {
    request: async () => ({ status: ++calls === 1 ? 503 : 200 }),
    sleep: async () => {},
  });
  assert.equal(r.result, "operational");
  assert.equal(calls, 2);
  assert.equal(r.version, 1);
});

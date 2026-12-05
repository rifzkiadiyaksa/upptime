import { createPublicKey, verify } from "node:crypto";
const ISSUER = "https://token.actions.githubusercontent.com";
export const AUDIENCE = "https://sso.rifzki.my.id/api/status/ingest";
let keyCache;
export function validateClaims(c, now = Math.floor(Date.now() / 1000)) {
  if (
    c.iss !== ISSUER ||
    c.aud !== AUDIENCE ||
    c.repository_id !== "567622455" ||
    c.repository_owner_id !== "29408949" ||
    c.repository !== "rifzkiadiyaksa/upptime" ||
    c.ref !== "refs/heads/master" ||
    c.workflow_ref !==
      "rifzkiadiyaksa/upptime/.github/workflows/monitor.yml@refs/heads/master" ||
    !["workflow_dispatch", "schedule", "push", "repository_dispatch"].includes(
      c.event_name,
    ) ||
    !/^\d+$/.test(String(c.run_id)) ||
    !c.jti ||
    !Number.isFinite(c.exp) ||
    !Number.isFinite(c.iat) ||
    c.exp < now - 30 ||
    c.iat > now + 30 ||
    c.iat < now - 900 ||
    (c.nbf && c.nbf > now + 30)
  )
    throw Error("Untrusted monitoring identity.");
  return c;
}
export async function verifyMonitorToken(value) {
  if (typeof value !== "string" || value.length > 16000)
    throw Error("Missing identity.");
  const parts = value.split(".");
  if (parts.length !== 3) throw Error("Invalid identity.");
  const h = JSON.parse(Buffer.from(parts[0], "base64url")),
    c = JSON.parse(Buffer.from(parts[1], "base64url"));
  validateClaims(c);
  if (h.alg !== "RS256" || typeof h.kid !== "string")
    throw Error("Invalid identity algorithm.");
  if (
    !keyCache ||
    keyCache.until < Date.now() ||
    !keyCache.keys.some((k) => k.kid === h.kid)
  ) {
    const r = await fetch(ISSUER + "/.well-known/jwks", {
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw Error("Identity verification unavailable.");
    const { keys } = await r.json();
    if (!Array.isArray(keys)) throw Error("Invalid verification keys.");
    keyCache = { until: Date.now() + 3600000, keys };
  }
  const jwk = keyCache.keys.find(
    (k) => k.kid === h.kid && k.kty === "RSA" && k.use === "sig",
  );
  if (
    !jwk ||
    !verify(
      "RSA-SHA256",
      Buffer.from(parts[0] + "." + parts[1]),
      createPublicKey({ key: jwk, format: "jwk" }),
      Buffer.from(parts[2], "base64url"),
    )
  )
    throw Error("Invalid monitoring signature.");
  return c;
}

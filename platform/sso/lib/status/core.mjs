export const STALE_MS = 12 * 60000;
export const PHASES = ["investigating", "identified", "monitoring", "resolved"];
export const IMPACTS = ["informational", "minor", "major", "critical"];
export function allowedAdmin(user) {
  return (
    !!user &&
    user.emailVerified === true &&
    user.email?.toLowerCase() === "rifzki@team.rifzki.my.id" &&
    ["admin", "superadmin"].includes(user.role) &&
    !user.banned
  );
}
export function allowedUrl(value) {
  const u = new URL(value);
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.hash ||
    (u.port && u.port !== "443") ||
    !h.includes(".") ||
    /[^a-z0-9.-]/.test(h) ||
    /^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.)/.test(h) ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  )
    throw Error("A public HTTPS URL is required.");
  return u.href;
}
export function serviceInput(b) {
  const name = text(b.name, 120),
    url = allowedUrl(b.url),
    slug = String(b.slug || new URL(url).hostname.replace(/[^a-z0-9]+/g, "-"));
  if (!/^[a-z0-9][a-z0-9-]{1,100}$/.test(slug))
    throw Error("Invalid service identifier.");
  const expectedMin = integer(b.expectedMin ?? 200, 100, 599),
    expectedMax = integer(b.expectedMax ?? 399, expectedMin, 599);
  return {
    name,
    url,
    slug,
    group: text(b.group || "Services", 80),
    description: String(b.description || "").slice(0, 500),
    enabled: b.enabled !== false,
    isPublic: b.isPublic !== false,
    expectedMin,
    expectedMax,
    timeoutMs: integer(b.timeoutMs ?? 10000, 2000, 20000),
    failureThreshold: integer(b.failureThreshold ?? 2, 1, 5),
  };
}
export function text(value, max) {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw Error("A required field is invalid.");
  return value.trim();
}
export function integer(value, min, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max)
    throw Error("A numeric field is out of range.");
  return n;
}
export function ids(value) {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > 100 ||
    value.some((id) => typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id))
  )
    throw Error("Choose at least one valid service.");
  return [...new Set(value)];
}
export function transition(previous, result, threshold = 2) {
  if (result === "unknown")
    return { ...previous, status: "unknown", failures: 0, successes: 0 };
  if (result === "operational")
    return {
      status: "operational",
      failures: 0,
      successes: (previous?.successes || 0) + 1,
    };
  const failures = (previous?.failures || 0) + 1;
  return {
    status: failures >= threshold ? "outage" : "degraded",
    failures,
    successes: 0,
  };
}
export function displayedStatus(
  service,
  now = Date.now(),
  maintenance = [],
  incidents = [],
) {
  if (!service.enabled) return "paused";
  if (
    !service.checkedAt ||
    !Number.isFinite(Date.parse(service.checkedAt)) ||
    now - Date.parse(service.checkedAt) > STALE_MS ||
    Date.parse(service.checkedAt) > now + 60000
  )
    return "unknown";
  if (
    maintenance.some(
      (m) =>
        !m.cancelled &&
        m.serviceIds.includes(service.id) &&
        Date.parse(m.startsAt) <= now &&
        Date.parse(m.endsAt) > now,
    )
  )
    return "maintenance";
  if (
    incidents.some(
      (i) =>
        i.phase !== "resolved" &&
        i.serviceIds.includes(service.id) &&
        i.impact !== "informational",
    )
  )
    return service.status === "outage" ? "outage" : "degraded";
  return service.status || "unknown";
}
export function maintenancePhase(m, now = Date.now()) {
  return m.cancelled
    ? "cancelled"
    : Date.parse(m.endsAt) <= now
      ? "completed"
      : Date.parse(m.startsAt) <= now
        ? "in_progress"
        : "scheduled";
}

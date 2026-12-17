export const FRESH_MS = 12 * 60 * 1000;
export function collectionDelayed(snapshot, now) {
  const at = Date.parse(snapshot?.monitor?.lastRun?.completed_at);
  return !Number.isFinite(at) || at > now + 60000 || now - at >= FRESH_MS;
}
// Fixed time slots preserve missing measurements and stay readable on mobile.
export function latencyBuckets(checks, now) {
  const width = 30 * 60 * 1000;
  const end = Math.floor(now / width) * width + width;
  const start = end - 48 * width;
  const buckets = Array.from({ length: 48 }, (_, i) => ({
    at: new Date(start + i * width).toISOString(),
    ms: null,
    count: 0,
    sum: 0,
  }));
  for (const c of checks) {
    const at = Date.parse(c.at);
    if (
      at > now ||
      at < start ||
      !Number.isFinite(at) ||
      c.result !== "operational" ||
      typeof c.ms !== "number" ||
      !Number.isFinite(c.ms) ||
      c.ms < 0
    )
      continue;
    const b = buckets[Math.floor((at - start) / width)];
    b.sum += c.ms;
    b.count++;
    b.ms = Math.round(b.sum / b.count);
  }
  return buckets;
}

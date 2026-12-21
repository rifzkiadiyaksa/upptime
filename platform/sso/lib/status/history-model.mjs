const HOUR = 3600000,
  DAY = 24 * HOUR;
export function historyWindow(range = "30d", now = Date.now()) {
  if (!["24h", "7d", "14d", "30d", "60d", "90d"].includes(range))
    throw Error("INVALID_RANGE");
  if (range === "24h")
    return {
      range,
      from: new Date(now - DAY).toISOString(),
      to: new Date(now).toISOString(),
      stepMs: HOUR,
      count: 24,
    };
  const count = Number.parseInt(range),
    today = Math.floor(now / DAY) * DAY;
  return {
    range,
    from: new Date(today - (count - 1) * DAY).toISOString(),
    to: new Date(now).toISOString(),
    stepMs: DAY,
    count,
  };
}
export function completeHistory(window, services, rows) {
  const index = new Map(rows.map((r) => [r.service_id + ":" + r.slot, r]));
  return {
    ...window,
    services: services.map((s) => ({
      id: s.id,
      buckets: Array.from({ length: window.count }, (_, slot) => {
        const r = index.get(s.id + ":" + slot) || {};
        return {
          at: new Date(
            Date.parse(window.from) + slot * window.stepMs,
          ).toISOString(),
          healthy: Number(r.healthy || 0),
          failed: Number(r.failed || 0),
          degraded: Number(r.degraded || 0),
          planned: Number(r.planned || 0),
          unknown: Number(r.unknown || 0),
          responseSum: Number(r.response_sum || 0),
          responseCount: Number(r.response_count || 0),
        };
      }),
    })),
  };
}

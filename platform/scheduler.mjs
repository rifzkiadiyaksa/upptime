export const WATCHDOG_STALE_MS = 8 * 60 * 1000;

export function needsCollection(snapshot, now = Date.now()) {
  const monitor = snapshot?.monitor;
  const checked = Date.parse(monitor?.lastRun?.completed_at);
  return (
    monitor?.status !== "healthy" ||
    !Number.isFinite(checked) ||
    checked > now + 60000 ||
    now - checked >= WATCHDOG_STALE_MS
  );
}

export async function scheduledCollectionNeeded(
  event,
  { fetcher = fetch, now = Date.now() } = {},
) {
  if (event !== "schedule") return true;
  try {
    const response = await fetcher(
      "https://sso.rifzki.my.id/api/status/public",
      {
        headers: { "Cache-Control": "no-cache" },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) return true;
    return needsCollection(await response.json(), now);
  } catch {
    // A failed public freshness check must not prevent authenticated collection.
    return true;
  }
}

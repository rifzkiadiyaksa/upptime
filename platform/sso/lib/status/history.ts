import "server-only";
import { query } from "../db";
import { historyWindow, completeHistory } from "./history-model.mjs";
export async function publicHistory(range = "24h") {
  const window = historyWindow(range);
  const services = await query<{ id: string }>(
    "select id from rifzki_status.services where is_public order by id",
  );
  const rows =
    range === "24h"
      ? await query(
          `
    select c.service_id, floor(extract(epoch from (c.checked_at-$1::timestamptz))/3600)::int as slot,
      count(*) filter(where c.result='operational' and not c.planned)::int as healthy,
      count(*) filter(where c.result='outage' and not c.planned)::int as failed,
      0 as degraded, count(*) filter(where c.planned)::int as planned,
      count(*) filter(where c.result='unknown' and not c.planned)::int as unknown,
      coalesce(sum(c.response_ms) filter(where c.result='operational'),0)::float8 as response_sum,
      count(c.response_ms) filter(where c.result='operational')::int as response_count
    from rifzki_status.checks c join rifzki_status.services s on s.id=c.service_id
    where s.is_public and c.checked_at >= $1::timestamptz and c.checked_at < $2::timestamptz
    group by c.service_id,slot`,
          [window.from, window.to],
        )
      : await query(
          `
    select d.service_id, d.day-($1::timestamptz at time zone 'UTC')::date as slot,
      d.healthy,d.failed,d.degraded,d.planned,d.unknown,d.response_sum,d.response_count
    from rifzki_status.daily d join rifzki_status.services s on s.id=d.service_id
    where s.is_public and d.day>=($1::timestamptz at time zone 'UTC')::date
      and d.day<=($2::timestamptz at time zone 'UTC')::date
    order by d.day`,
          [window.from, window.to],
        );
  return completeHistory(window, services, rows);
}

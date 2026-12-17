# Trust

Public status: https://status.rifzki.my.id
Administration: https://sso.rifzki.my.id/status-admin

Rifzki service availability, incident timelines, scheduled maintenance and measured response history. Sign in with the existing Rifzki ID SSO; only the verified status owner with a current administrator role can manage records.

## Responsibilities

| Component | Responsibility |
| --- | --- |
| cron-job.org | Dispatch `monitor.yml` every five minutes |
| GitHub Actions collector | Read the registry, probe each enabled service once per cycle, publish measurements |
| GitHub scheduled watchdog | Every 15 minutes, collect only if the last successful collection is at least eight minutes old; skip probes when primary monitoring is fresh |
| Existing Rifzki ID application | Authorize administrators, validate GitHub workload identity, store status data in its existing PostgreSQL database |
| GitHub Pages | Serve the static ReUI public interface |
| Existing Radar proxy | Visitor-driven regional context; separate from service availability |

The collector uses short-lived GitHub OIDC identity. The cron dispatch still requires its existing GitHub Actions-scoped token. Keep that token valid. If cron reports HTTP 401, regenerate its fine-grained token in GitHub (only this repository; Actions read/write), replace the Authorization header directly in cron-job.org, verify a successful test run, then re-enable the job. Do not re-enable a job with invalid credentials; repeated failures can disable it again. No credential belongs in the public frontend.

## Administration

Open the administration address and sign in with Rifzki ID. Services: add a public HTTPS target, configure the expected HTTP range and failure threshold, then save. Changes apply to the next collection. Pause monitoring or hide a service to archive it without deleting history. Incidents: select affected services, publish progress, and add a root cause. Automatically detected incidents resolve after a measured recovery. Maintenance: select services and a start/end window; the form identifies the local time zone and stores UTC timestamps. The audit tab records configuration changes.

## Status semantics

One failed cycle is degraded by default; two consecutive failed cycles confirm an outage. A successful check confirms recovery. Rate limiting, an edge challenge or missing measurements remains unconfirmed. Data older than 12 minutes is never marked healthy. Monitoring infrastructure health and service availability are separate signals. Availability percentages describe observed samples, exclude planned maintenance, and do not infer success during missing periods or constitute an SLA.

## Development

```sh
npm ci
npm ci --prefix web
npm test
npm run build
npm run preview
```

The development frontend proxies `/api/status` to the existing SSO application running locally on port 5186. Never copy production secrets into this repository. The canonical additive SSO extension is under `platform/sso`; the applied private-schema migration is under `supabase/migrations`. Deploy that extension into the existing SSO application, preserving its other production files and environment, before publishing the collector workflow.

`site.yml` builds only on source changes or manual dispatch. It never probes services and is not triggered by a monitoring completion. `monitor.yml` uses cron-job.org as the primary five-minute scheduler, plus a GitHub recovery watchdog, and does not commit to the repository. The watchdog is best-effort, does not need the cron dispatch token, and shares the same serialized collector and idempotent five-minute sample keys. Native GitHub schedules can be delayed, so this backup does not replace the primary five-minute cadence. Legacy Upptime generators are retained for manual historical operations only. The old `.upptimerc.yml`, `frontend`, `history`, `graphs` and `api` directories are legacy records, not the new live configuration source.

## Limits and resilience

Maximum 50 enabled public-HTTPS monitors. DNS answers and each redirect are validated and pinned against private-network access. Each failed probe retries once within a bounded timeout. A cycle is idempotent; repeated deliveries do not create duplicate checks or incidents. Raw measurements retain 14 days, daily aggregates 365 days, and run diagnostics 30 days. No VPS, new database project, paid Cloudflare binding or new authentication system is introduced.

The data API intentionally shares the existing SSO application's availability. If it is unavailable, the static interface retains explicitly dated prior data when available and marks expired measurements unconfirmed. This is not independent multi-region monitoring.

## License and historical attribution

Legacy monitoring originated with [Upptime](https://github.com/upptime/upptime). Preserve [LICENSE](LICENSE). Historical data in `history` retains its original [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). UI components use [ReUI](https://reui.io) and shadcn.

# Global availability period

Public Trust defaults to a 30-day history window. One shared selector changes availability bars, sample percentages and detail response-time averages for all services. The dropdown options are 30 days, 60 days and 90 days only. Current operational status remains live and checks remain every five minutes. The chosen range survives navigation within the app and resets to 30 days on a new load.

The additive public GET /api/status/history?range=30d|60d|90d endpoint returns aggregates for public services only, with one request per selected range and visible-tab refresh every 60 seconds. CDN responses cache for 60 seconds with bounded stale revalidation. This endpoint reads existing data and does not probe services, call Radar, write monitoring records, modify authentication or add storage.

The selectable periods use the existing UTC daily summaries: N calendar days including today. The displayed UTC boundaries make this distinction visible. Raw retention remains fourteen days; 30/60/90-day views work from daily aggregates without retaining extra raw data.

Empty slots are unmeasured, never healthy or zero latency. Sample availability is healthy / (healthy + failed + degraded), excluding planned and unknown samples, as before. Counts are visible so a sample percentage is not presented as proof of continuous coverage. Response averages use responseSum/responseCount; no missing values are interpolated. CSV export follows the selected aggregate period. Incident pagination remains independent of the availability selector.

Validation: 29 unit/invariant tests pass, plus read-only queries against the existing database for every range with aggregate totals compared to source counts. Production frontend build and TypeScript pass. Initial browser QA checked default 24h (subsequently changed to 7 days), switching all 22 services to 7/14/30 buckets, range inheritance on detail, Indonesian labels and 390px mobile layout without horizontal overflow. ReUI Select and existing theme/components are preserved. Existing bundler warnings concern shared chunk size and vendor directives.

Legacy 24h/7d/14d API values remain accepted for cached older clients during rollout but are absent from the UI. The API default is now 30d. No extra retention, probes or scheduled jobs were introduced.

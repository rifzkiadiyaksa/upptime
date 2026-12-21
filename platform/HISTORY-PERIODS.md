# Global availability period

Public Trust defaults to a rolling 24-hour window. One shared selector changes availability bars, sample percentages and detail response-time averages for all services. Options are 24 hours, 7 days, 14 days and 30 days. Current operational status remains live and checks remain every five minutes. The chosen range survives navigation within the app and resets to 24 hours on a new load.

The additive public GET /api/status/history?range=24h|7d|14d|30d endpoint returns aggregates for public services only, with one request per selected range and visible-tab refresh every 60 seconds. CDN responses cache for 60 seconds with bounded stale revalidation. This endpoint reads existing data and does not probe services, call Radar, write monitoring records, modify authentication or add storage.

24 hours uses actual raw check timestamps grouped into 24 hourly slots anchored at the rolling start time. Longer periods use the existing UTC daily summaries: N calendar days including today. The displayed UTC boundaries make this distinction visible. Raw retention remains fourteen days; thirty-day views work from daily aggregates without retaining extra raw data.

Empty slots are unmeasured, never healthy or zero latency. Sample availability is healthy / (healthy + failed + degraded), excluding planned and unknown samples, as before. Counts are visible so a sample percentage is not presented as proof of continuous coverage. Response averages use responseSum/responseCount; no missing values are interpolated. CSV export follows the selected aggregate period. Incident pagination remains independent of the availability selector.

Validation: 29 unit/invariant tests pass, plus read-only queries against the existing database for every range with aggregate totals compared to source counts. Production frontend build and TypeScript pass. Browser QA checked default 24h, switching all 22 services to 7/14/30 buckets, range inheritance on detail, Indonesian labels and 390px mobile layout without horizontal overflow. ReUI Select and existing theme/components are preserved. Existing bundler warnings concern shared chunk size and vendor directives.

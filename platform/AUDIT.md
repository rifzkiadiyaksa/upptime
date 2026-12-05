# Monitoring audit — 5 December 2026

## Confirmed findings

- The repository's native monitor schedule, external cron dispatch, independent site schedule and build-time endpoint probes overlapped. Legacy graph/summary/updater jobs added independent maintenance paths. The replacement assigns one scheduler, one collector, one persisted registry and source-triggered UI releases.
- Site build run 45592532460 (25 November, 10:11 UTC), job 139130151000, failed with a `TimeoutError` while `frontend/build.mjs:32` fetched prior telemetry from raw.githubusercontent.com with a 20-second deadline. Application tests had passed. This was a data-fetch/build failure, not evidence of a monitored website outage. The new build performs no remote data collection.
- Pages deployments 45651766232 (25 November, 16:13 UTC) and 45650536016 (16:02 UTC) failed with GitHub Pages HTTP 500 responses after successful builds. Those platform deployment errors cannot honestly be described as URL failures.
- Logs for Site CI run 46199100594 (28 November, 22:56 UTC) could not be recovered (BlobNotFound). Its exact cause remains unverified.
- Versioned legacy archive pages referenced by a cached index could disappear during the next five-minute publish. Migration used a consistent gh-pages Git snapshot, 3dcb0a45e1fa26056a3973325fa78b9e5a0353be, to preserve 467 relevant deduplicated incidents and 54,444 actual telemetry samples. Removed services were not reintroduced.
- Recent external workflow dispatches observed in the initial audit arrived at five-minute intervals and succeeded. Historical cron-job.org error details are still pending authenticated access; no unsupported root-cause claim is made for those emails.

## Validation

25 automated tests cover workload claims, network-target restrictions, retry behavior, outage/recovery transitions, stale-data handling, admin identity restrictions, Radar caching and workflow separation. An integration check against the existing database verified configuration version conflicts, delivery replay protection, automatic recovery, maintenance validation and exclusion of private records from public results; its private fixtures were removed. All nine status tables have RLS enabled, and anonymous/authenticated browser roles have no schema access. The initial retained dataset occupied an existing database of approximately 26 MB.

The local public preview was inspected at desktop and 390-pixel mobile widths, including Arabic RTL and paginated history. Further production and authenticated-admin verification belongs in the release record; a successful build alone is not an end-to-end verification.

## Release order and recovery

1. Apply the additive private-schema migration to the existing SSO database; preserve identity tables.
2. Extend the exact existing Rifzki ID production source and test its build. Baseline SSO deployment: dpl_2HxfnY2j9R8iztjESY7JsENiezQA. Preview build: dpl_HMDSrueHZ3SPauVtAUVH6r6Rbaz9.
3. Publish the SSO extension before changing the GitHub collector and public interface in one atomic source commit.
4. Verify authenticated administration, anonymous rejection, actual GitHub OIDC ingestion, two external schedule cycles and public/mobile rendering.

If the SSO extension fails, restore the recorded SSO baseline deployment. The additive status schema may safely remain. If reverting the GitHub release, restore the previous monitoring/site workflows together to avoid mixing data producers. Never force-push over unrelated commits. Do not remove legacy records or credentials during rollback.

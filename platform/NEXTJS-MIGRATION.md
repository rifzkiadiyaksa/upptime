# Next.js migration and scroll verification

The public frontend and static admin console now build with Next.js 16.5.3 App Router. The former Vite entry points, configuration and dependencies are removed. Next.js still uses React internally; this is an actual Next build, not a renamed Vite app.

- Public pages use Next static export at the existing GitHub Pages domain. No Next server/VPS is required. Live status data remains visitor-requested from the existing SSO API; builds never run probes or fetch monitoring/Radar data.
- The console has a separate Next basePath export for /status-console/. The public entry imports no AdminApp code. SSO session, owner authorization, CSRF, database and monitoring scheduler are unchanged.
- Existing hash URLs remain compatible. Browser-only media/hash initialization moved into effects, allowing Next to prerender real loading/header/footer HTML without hydration mismatches.
- Next bootstrap scripts are exported byte-for-byte as self-hosted files so the existing script-src self policy is preserved. No unsafe-inline/eval script permission or new script origin was added.
- Source CI still creates one public release per final commit. Its build produces the public export and the separately mounted SSO console artifact; the latter is not published to the public admin URL, which remains a sign-in redirect.
- Scroll changes from SCROLL-PERFORMANCE.md are included: memoized plots, native hover details, skipped offscreen paint at a stable 24px plot height, and non-urgent refresh transitions.

Validation: Next production builds for both mount points, frontend/backend regression suite (39 tests), script/file completeness (14 script references per entry; no executable inline bootstrap), production static hydration with the retained CSP, public service search/detail/hash navigation, English/Indonesian maintenance, 390px mobile layout, and exported admin unauthenticated sign-in behavior. No runtime console errors occurred in the exported-page checks. The existing SSO API correctly rejects local preview origins, so live status population is verified on the production status domain after release.

The native scroll reproduction showed zero extra React commits after the fix versus four before; this is not a 200-user server load test and does not establish API concurrency capacity. Each visitor renders the page on their own device.

Release checks also retained the complete original SSO source inventory despite incomplete file listings from the deployment service. The console export directory/mount mismatch was detected, reverted to the previous live console, and corrected; the build now asserts the actual exported script prefix and a regression test prevents changing the export output directory accidentally.

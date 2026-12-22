# Service directory scroll audit

## Findings

- 19 public services render 1,710 daily history buttons. Each button previously updated React state on mouse enter/leave. Scrolling underneath a stationary pointer could therefore rerender the affected 90-button plots despite unchanged history.
- The earlier formatter memoization removed repeated date formatting but did not remove these hover-driven React commits or offscreen plot rendering work.
- The list already used native scrolling; no custom wheel interception, expensive blur layer or scroll-triggered fetch was found in this directory.

## Changes

- Isolated each static 90-day button plot in a memoized component. Caption changes no longer reconcile all its buttons.
- Native title tooltips provide hover details. React caption updates happen on deliberate focus/tap/click, rather than pointer movement while scrolling. Arrow keys, Home/End, translated labels and one tab stop per plot remain available.
- Browser-native content-visibility:auto skips offscreen plot layout/paint. The intrinsic size is the plot's real 24px height, avoiding guessed service-row heights and scrollbar jumps. Focused plots return to visible containment so keyboard outlines are preserved. Older browsers retain normal rendering as a fallback. This does not remove history from the DOM or accessibility tree: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/content-visibility
- Periodic public snapshot/history updates use React transitions so input and scrolling have priority. Polling intervals, health criteria and freshness expiration are unchanged.

## Verification

A temporary development-only React Profiler output was used with real public API data. Moving the pointer onto a history bar, scrolling down two pages, then eight smaller upward wheel operations produced 4 additional React commits (~21.4ms total React render work) before the fix. Repeating that sequence after the change produced 0 additional commits. These measurements describe this controlled development-browser reproduction, not a universal FPS/device benchmark.

Directory scroll height stayed 3282px; plot heights stayed 24px. Keyboard focus to an initially offscreen final-service plot scrolled it into view correctly. Checked service search, English/Indonesian history labels, dark mode, 390px mobile layout without horizontal overflow, and keyboard Home navigation. Profiler output and local proxy configuration were removed before the production build.

Frontend TypeScript/build, 36 existing behavioral/translation/security tests and git whitespace checks passed. No backend, cron, monitoring target, auth, Radar or admin deployment changes are required.

## Concurrency boundary

Each visitor renders the directory on their own device. Two hundred simultaneous visitors do not share this React rendering workload. Shared API capacity is a separate concern: CDN caching reduces backend work, but these scroll checks are not a 200-user load test and make no capacity guarantee.

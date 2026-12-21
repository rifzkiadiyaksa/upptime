# Fixed 90-day public availability history

Trust displays a fixed 90-day history on desktop and mobile. There is no public period dropdown. Availability bars, sample percentages, detail response-time averages and CSV exports use this same window. Health checks continue every five minutes; the current status banner remains live.

Mobile keeps all 90 daily bars in one proportional row with one-pixel gaps and a 24px chart height, without horizontal page scrolling. The summary shows 90 days, measured availability and Now. Sample counts remain in the reserved caption, which shows the day details on hover, focus or tap. Keyboard navigation uses one tab stop per chart plus arrow keys, Home and End.

The existing public GET /api/status/history?range=90d endpoint reads 90 UTC calendar days including today from existing daily summaries, with one shared request for all services and visible-tab refresh every 60 seconds. Responses use existing CDN caching. No new backend, retention, Radar requests, probes or scheduled jobs are introduced. Other API ranges remain accepted for older cached clients but are not exposed in the UI.

Empty slots are unmeasured, never healthy or zero latency. Sample availability is healthy / (healthy + failed + degraded), excluding planned and unknown samples. Counts are visible so percentages do not imply continuous coverage. Response averages use responseSum/responseCount; missing values are not interpolated. Incident pagination is independent of availability history.

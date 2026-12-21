# English / Indonesian content audit

## Fixed

- Added independent en-US/id-ID content to maintenance title/description; incident title/description/root cause and each public update; service name/category/description.
- Admin editors show both languages together (stacked on mobile). Titles and service names/categories require both languages. Optional prose, when used, must be completed in both languages. Server validates length, shape, allowed fields and pair completeness before any write. Canonical text remains English for legacy readers.
- Public cards, sidebar summaries, details, incident timeline/history, affected-service names, service categories/search and chart accessibility labels select the active content language. Language switching uses the same cached snapshot; no translation service or extra Radar calls.
- Service administration labels, category filters, name sorting, export headers/content, duplication and error messages honor the selected language. Audit log identifiers and technical URLs/status codes remain exact.
- Localized the accessible dialog close button through composition; installed ReUI components/theme/motion remain unchanged.
- Covered all known imported Upptime report/recovery templates while preserving commit IDs, links, duration and HTTP evidence. Arbitrary original prose is retained as fallback, not automatically labelled translated.

## Existing data

Additive JSONB columns on the existing four private status tables. No new database, auth user, public grant, paid API or scheduler. Existing RLS remains in force.

All 24 retained service records, both existing maintenance records and all 3 native automatic incidents received reviewed/deterministic bilingual content. Automatic failure and recovery writes now include both copies. Original maintenance dates and raw historical columns were preserved; the KR maintenance was saved/read through the native mutation function to verify persistence. Public inventory remains 19 services.

Existing service Trash/bulk-operation behavior from the current production SSO deployment was preserved in the source; no restored or newly monitored services were introduced.

## Validation

- 36 Node tests, including pair validation, empty optional fields, length/type checks, persistence-compatible content structure, missing-translation fallback, legacy templates and a source-label/API-error dictionary coverage check.
- Frontend TypeScript and production build; targeted backend TypeScript check.
- Native database read/save/read verification: both copies retained, English-only attempt rejected with no version change, maintenance dates unchanged, 19 public services retained.
- Browser checks: English/Indonesian maintenance cards, incident history, title/description/update/root-cause fields, editing existing KR copies, required missing-ID validation, submitted payload, 390px stacked fields and public layout.
- Security advisor reported no findings before the additive migration. Admin still uses the existing owner-only SSO session and CSRF.

## Deliberate invariants / limitations

Brand/domain names, machine audit identifiers and the requested infrastructure footer stay unchanged. New editorial content must be authored in both languages; no paid or speculative automatic translation is introduced. Unknown future legacy prose falls back to the available original, and its editor exposes the original for translation.

ReUI: existing controls reused, no new motion; loading/empty/error states retained. C1-C3 reviewed with no new motion or raw state colors. C4 retains existing real-clock freshness calculations and native service filters (outside the bilingual editor change); no mock monitoring data. No lint script is configured; TypeScript, test suite and git whitespace check used instead.

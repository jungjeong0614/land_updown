# MOLIT data recovery and operational verification (v2026.12.16.01 draft)

## Schedule and notification
- Collector: 06:07 through 20:07 KST every hour. Today's verified source snapshot collected after 06:00 KST skips API collection. Manual workflow dispatch and watchdog recovery default to force=false; force=true is an explicit override only.
- Independent GitHub Actions watchdog: 07:35 through 20:35 KST; final check 21:05. It checks the production manifest and a hash-verified current-month partition from each of the three provinces. If source data is stale and there is no active collector, it dispatches recovery. If the repository is current but the site is not, it reports the production mismatch rather than unnecessarily re-collecting data.
- Morning (09:35) and final (21:05) checks fail when not verified, enabling GitHub Actions failure notifications for the account that has enabled them. GitHub scheduling can be delayed. Confirm the recipient's Actions email/notification settings after approved deployment; this draft does not send notifications to an unconfigured external destination.
- The two workflows operate independently of admin login/Supabase, but share the GitHub Actions scheduler. A separate external uptime/notification service is optional for monitoring a GitHub-wide outage.

## Recovery safeguards
- Up to five requests per page per pass on transient transport/HTTP 5xx failures, with waits of 10, 30, 60 and 120 seconds plus up to one second of jitter. Authorization/quota errors stop immediately rather than hammer the upstream API. Logs show only sanitized exception types and response codes (no API keys, request URLs or response bodies).
- Sequential API calls with 0.75-second pacing after every successful page, including the first page of a multi-page result. A 32-minute collection budget and circuit breaker after three consecutive failed partitions allow checkpoint saving before the 45-minute workflow timeout. A second pass targets only incomplete partitions; subsequent same-day runs resume validated checkpoints when available.
- Checkpoints include verified public snapshots only, are keyed by Korean date and scoped to the main branch cache. Only current-day snapshots collected after 06:00, no older than six hours, with matching identity, digest, and count checks qualify for reuse. A cache miss or corruption causes safe re-collection; cache eviction or abrupt cancellation can lose checkpoint progress but never changes published data.
- Never emit summary.json for incomplete coverage. The existing publisher's schema, full-coverage, historical reconciliation, identity, and immutable snapshot protections remain in place. Publishing remains atomic on molit-data; main and all user storage stay unchanged.
- After successful publication, compare the actual production manifest against the expected source and verify one current-month payload per province via SHA-256. Retry the production check briefly to tolerate propagation. A verified dataset may exist even if the latest actual transaction date is older than yesterday.

## Admin and GA4
- Admin Data Update tab lazily loads operational health and the live manifest. Public health endpoint emits only sanitized operational status, never upstream request URLs, credentials, or user information; no new GA4 events or dimensions. Existing admin authentication remains unchanged.
- The operational health record is written only by the collector, not the watchdog; when health is unavailable or out of date, the admin displays what the live manifest alone establishes. A failed or stale live request is not shown as fresh.

## Before release
- Develop on dev-molit-resilience-20261216 based on approved main. Vercel deployments for the branch are disabled.
- Run collection/recovery unit tests, source/live-proxy tests, web admin fixtures, existing saved-home and search tests, and the full build on GitHub Actions. Verify that the previous public snapshot remains served on failure.
- Explicit approval is required before updating main or Vercel. After deployment, verify the real health endpoint, admin data tab, collector and watchdog schedules, and the notification channel. A live run with the actual API/Actions cache is required to verify end-to-end recovery. Do not mark it tested based on mocks alone.


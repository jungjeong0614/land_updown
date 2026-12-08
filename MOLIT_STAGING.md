# MOLIT API development staging
- Endpoint: general apartment trade API (15126469), XML.
- Set repository Actions secret MOLIT_API_KEY. No key in source, browser, or artifacts.
- On dev push to collector files, run unit tests and a previous-month Jongno smoke test. The workflow is read-only; it does not modify any existing data or deploy.
- Optional manually dispatched full Seoul 3-month snapshot (workflow dispatch requires workflow registration on default branch; do not merge without approval).
- Snapshots are separated by district and contract month, exclude cancelled records, retain direct/broker flag, and group by integer area. Identical projected rows are retained to avoid deleting genuine transactions; replace entire verified month partitions rather than append.
- Next: verify actual API schema, quota, complete capital region code mapping (including Incheon 2026 reorganization), historical reconciliation of legacy Seoul and v2 data, staged manifest and consumer integration. Do not activate schedule, overwrite live data, or expose API until validation and explicit production approval.
- GitHub scheduled workflows only execute on the default branch; production schedule requires separately approved change.
- GA4 unchanged: this is a backend collection job, not a user event. Admin ingestion health and Toss remote dataset access remain follow-up.

## Capital-region validation
- Current legal district codes include the 2026 Hwaseong and Incheon reorganizations. Current three-month snapshots are grouped by service city; old administrative-code months are deliberately blocked until verified.
- Dev push runs full capital collection and creates immutable, hashed city/month files in the workflow artifact only. No automatic merge, live replacement, or deployment.
- Before publishing: reconcile overlaps and exact complex identities with legacy files, verify quota and all district results, implement versioned manifest consumption and failure fallback, then approve production activation separately.

## Shared loader (development)
Web and Toss share the loader. Toss uses production HTTPS only for published live manifests and immutable public data files; bundled baseline files stay local. Web reads the same manifest. Missing, malformed or staged manifests cannot replace baseline. Published partitions replace legacy transactions in the corresponding city/month, including cancellations. The compact Seoul optimization is disabled only when an overlay is relevant. Admin shows published snapshot count and collection time, without GA4 changes.
Publishing remains disabled; validate exact legacy identities and coverage before marking manifests published. Retain all previously published partitions. Daily schedule and market report recomputation require further validation and explicit activation.

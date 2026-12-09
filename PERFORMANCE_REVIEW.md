# 2026-12-09 code and performance review (dev only)

Baseline: 8184a2a2ca3199e032023f6a7e7440de17d39a23.
- Search filtering is now a shared module exported from the Toss source to the web build. Web keeps its table schema, sort and analytics contracts.
- Historical files use a bounded parsed-file LRU (32 files, 260k trades), replacing the previous text-only cache. Completed merge plans use a second bounded LRU (8 plans, 180k trades); keys include file names, hashes and selected regions, and incomplete or failed loads are never cached. Cached row arrays are read-only by convention.
- Replaced-month lookup is indexed per city instead of serializing an array for every trade.
- Direct personal-page URLs no longer start the hidden default search; first return to search starts it normally.
- Unused monthly metrics and chart-series computation removed from tradeStats; current price/peak/year extrema unchanged.
- Storage keys/schema, purchase price, ranking semantics, GA4 events/consent, data collection and UI unchanged.
- Benchmark compares actual public data against baseline in isolated Node contexts; measures local file read/parse and merge latency, not real network or mobile rendering. Do not interpret times as real production page speed.
- Next phase (requires approval for visual changes): mobile results cards, collapsible filter summary, explicit comparison scope, regional history shards, background worker, split inline page scripts/styles after regression coverage. No production or preview deployment without approval.

## Second stage (approved UI, still dev only)
- Responsive search cards at <=700px (30 per page), existing desktop table otherwise (100 per page); same data and actions. Collapsible applied-filter summary, last successful search conditions saved locally; favorites sort without changing stored ordering. Exclusive square metres shown first, estimated pyeong kept secondary and existing filters unchanged.
- Personal comparisons fetched only on expansion. Nested higher-return list and full comparison ranking remain folded until requested. Whole ranking includes own apartment using actual purchase price and original comparison rules.
- Static Seoul history is split into 25 district files per cohort at build time; supported selective queries of up to eight districts use those files, all-city search and unsupported browser retain old paths. Original historical files remain untouched. Both web and Toss use the same generator; data parity benchmark exercises generated shards and tracks payload bytes.
- Five parameter-free web analytics events added to admin; no saved apartment data sent. Toss still does not use external behavior analytics.
- Live API request bundling reviewed: per-file immutable cache/integrity semantics must be preserved. Prefer publishing prebuilt aggregate snapshots with validated constituent hashes, not a runtime fan-out endpoint that shifts load to Vercel. Not implemented in this stage; require isolated staging data publication tests before switching. Further wholesale script/style splitting and worker adoption deferred until regression baseline is complete; no live data branch change.

- Search page's large inline controller and stylesheet moved into `search-web.js` and `search-web.css`; report generator, Toss prepare and regression tests consume the same source. HTML now contains primarily page structure and independent consent/ad code. Tested full nested comparison with public apartment fixture.

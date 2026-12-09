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

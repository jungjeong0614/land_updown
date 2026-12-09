# Source map

Edit canonical sources, not generated public files. Web and Toss share purchase logic.

| Feature | Canonical source | Web build output |
|---|---|---|
| Purchase UI | toss-app/src/buy-ui.js | public/buy-ui.js |
| Purchase styles | toss-app/src/buy-ui.css | public/buy-ui.css |
| Purchase calculations | toss-app/src/buy-core.js | public/buy-core.js |
| Personal data | toss-app/src/personal-data.js | public/personal-data.js |
| Search calculations | toss-app/src/search.js | public/search-core.js |
| Market calculations | toss-app/src/market-live-core.js | public/market-live-core.js |
| Web layout | layout-fixes.css, personal-web.css, search-web.css | public/ (same names) |
| Export | scripts/export-public.cjs | public/ |
| Release records | release-history.json | generated admin history |

Vercel runs generate-market.cjs and export-public.cjs. A missing root buy-ui.js is expected. Inspect the canonical path and build mapping before diagnosing deletion.

Before each release compare main and development refs; never merge unrelated diverged history. Preserve local storage keys and analytics consent. Run purchase, personal and responsive tests; verify production assets and record the release only after verification.

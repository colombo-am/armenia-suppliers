# price-search

Local prototype: one search over prices that Armenian **importers and producers** publish on their own
sites, plus SAS's own imports and Yerevan City's full catalogue (its own imports can't be told apart). Not
published; see `SOURCES.md` for which sources are used and why.

Items are never merged by name: each result is one seller's listing, linked to its page.

## Layout

| Path | Role |
|---|---|
| `scraper/sources.ts` | Parsers for Food Depot (product service), Grand Candy and Narim (listing pages) |
| `scraper/shops.ts` | SAS and Yerevan City parsers, pack size and unit price |
| `scraper/collect.ts` | Reads every source into `data/products.json` and `web/data/products.json` (`npm run collect`, ~15 min) |
| `scraper/fetch.ts` | Polite requests, per-host intervals, 429/5xx backoff, atomic JSON writes |
| `scraper/tests/` | `node:test` on small hand-written samples of each source's markup |
| `web/index.html`, `web/src/` | Global search (TypeScript, compiled to `web/js/` by `npm run build`) |
| `web/suppliers.html` | Importers and producers without public prices, with contact pages (`web/data/suppliers.json`, kept by hand) |

Needs Node 24+.

```bash
npm install
npm run build        # web/src -> web/js
npm run check        # typecheck + tests
npm run collect      # refresh the data (~15 min)
```

View locally with pm2 (see `ecosystem.config.cjs`):

```bash
pm2 start ecosystem.config.cjs --only price-search-web,price-search-build   # http://localhost:8766
```

or without pm2: `npm run build && cd web && python3 -m http.server 8766`.

Code MIT (`LICENSE`), data CC BY 4.0 (`LICENSE-DATA.md`).

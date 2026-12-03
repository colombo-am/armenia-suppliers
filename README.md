# armenia-suppliers

Local prototype for buying everyday supermarket goods (food, drinks, household and hygiene goods) directly
from Armenian **importers and producers**:

- a registry of suppliers with contacts checked on their own sites (shown on `web/suppliers.html`); it also
  records the aisles they cover and whether they sell to private buyers, and grows with the `sup-find`
  Claude Code skill;
- one search over the prices importers and producers publish, plus SAS's own imports and Yerevan City's full
  catalogue (its own imports can't be told apart). Items are never merged by name: each result is one
  seller's listing, linked to its page.

Published at https://colombo-am.github.io/armenia-suppliers/ (deployed from `develop` by `.github/workflows/pages.yml`); see `SOURCES.md` for which sources are used and why. The deploy adds the files search engines and LLMs read (`scraper/seo.ts`: canonical, hreflang, Open Graph and JSON-LD tags, a no-JavaScript supplier list, `sitemap.xml`, `llms.txt`, `llms-full.txt`) and then notifies IndexNow.

To grow the registry, start Claude Code in this folder and run `/sup-find [product | brand | aisle]`
(`.claude/skills/sup-find/`).

## Layout

| Path | Role |
|---|---|
| `scraper/sources.ts` | Parsers for Food Depot (product service), Grand Candy and Narim (listing pages) |
| `scraper/shops.ts` | SAS and Yerevan City parsers, pack size and unit price |
| `scraper/collect.ts` | Reads every source into `data/products.json` and `web/data/products.json` (`npm run collect`, ~15 min) |
| `scraper/fetch.ts` | Polite requests, per-host intervals, 429/5xx backoff, atomic JSON writes |
| `scraper/suppliers.ts` | Supplier registry schema, validation, robots.txt rules, page contact signals, brand leads |
| `scraper/supplier_cli.ts` | Registry tools for the skill: `validate`, `gaps`, `leads`, `check <url>`, `add <file>` |
| `scraper/tests/` | `node:test` on small hand-written samples of each source's markup |
| `web/index.html`, `web/src/` | Global search (TypeScript, compiled to `web/js/` by `npm run build`) |
| `web/suppliers.html` | Importers and producers without public prices, with contact pages (`web/data/suppliers.json`, edited through `scraper/supplier_cli.ts`) |

Needs Node 24+.

```bash
npm install
npm run build        # web/src -> web/js
npm run check        # typecheck + tests
npm run collect      # refresh the data (~15 min)
```

View locally with pm2 (see `ecosystem.config.cjs`):

```bash
pm2 start ecosystem.config.cjs --only armenia-suppliers-web,armenia-suppliers-build   # http://localhost:8766
```

or without pm2: `npm run build && cd web && python3 -m http.server 8766`.

Code MIT (`LICENSE`), data CC BY 4.0 (`LICENSE-DATA.md`).

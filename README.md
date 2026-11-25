# price-search

Local prototype: one search over prices that Armenian **importers and producers** publish on their own
sites, plus the goods supermarkets import themselves. Retail shop comparison is out of scope. Not
published; see `SOURCES.md` for which sources are used and why.

Items are never merged by name: each result is one seller's listing, linked to its page.

## Layout

| Path | Role |
|---|---|
| `scraper/sources.py` | Parsers for Food Depot (product service), Grand Candy and Narim (listing pages) |
| `scraper/shops.py` | SAS section parser, pack size and unit price; Yerevan City parsers (not collected, see SOURCES.md) |
| `scraper/collect.py` | Reads every source into `data/products.json` and `web/data/products.json` (`python3 scraper/collect.py`, ~8 min) |
| `scraper/fetch.py` | Polite requests, per-host intervals, 429/5xx backoff, atomic JSON writes |
| `scraper/tests/` | pytest on small hand-written samples of each source's markup |
| `web/index.html` | Global search |
| `web/suppliers.html` | Importers and producers without public prices, with contact pages (`web/data/suppliers.json`, kept by hand) |

View locally: `cd web && python3 -m http.server 8766`, then open http://localhost:8766

```bash
python3 -m pytest -q scraper/tests
```

Code MIT (`LICENSE`), data CC BY 4.0 (`LICENSE-DATA.md`).

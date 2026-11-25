# price-search

Local prototype: compare prices that Armenian shops publish on their own sites, supermarkets first
as a baseline. Not published; see `SOURCES.md` for which sources may be used and why.

## Matching rule

Listings are the same product only when both shops show the same barcode. Otherwise items are
compared as *comparable* (same staple, e.g. milk 3.2 %) by price per kg / l / piece, and are never
merged by name.

## Layout

| Path | Role |
|---|---|
| `scraper/shops.py` | Per-shop parsers (SAS section pages, Yerevan City product pages), pack size and unit price |
| `scraper/basket.py` | Cheapest similar products per kg / l for 18 staples into `web/data/basket.json` |
| `web/` | Comparison page; view it with `cd web && python3 -m http.server 8766`, then open http://localhost:8766 |
| `scraper/collect.py` | Reads every source into `data/prices.json` (`python3 scraper/collect.py`) |
| `scraper/fetch.py` | Polite requests, disk cache, atomic JSON writes (copied from officials-connections) |
| `scraper/tests/` | pytest on small hand-written samples of each shop's markup |

```bash
python3 -m pytest -q scraper/tests
```

Code MIT (`LICENSE`), data CC BY 4.0 (`LICENSE-DATA.md`).

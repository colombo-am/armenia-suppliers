# Sources survey (2026-11-25)

Rule: a page is used only when robots.txt allows it; one request a second with the project user agent
`colombo-am-research/0.1 (+https://github.com/colombo-am)`; no browser-like headers. Only facts are
stored (name, pack size, price, unit price, barcode, link, and the address of the seller's own product
image, which the page shows by linking to it; images are never copied) — never descriptions.

| Shop | robots.txt | Prices without login | Barcode | Where the data is | Status |
|---|---|---|---|---|---|
| SAS (sas.am) | allows `/catalog/`; disallows `*/search/`, `/ajax/`, `*PAGEN*` (paging) | yes | no (internal "product code" only) | section pages list name, price and the shop's own price per kg/l/pcs (~25 per page, first page only because paging is disallowed) | collected: own-import and own-brand sections only (see below); terms (.docx) not read, owner chose to proceed |
| Yerevan City (yerevan-city.am) | `Allow: /`, product sitemaps | yes | yes — schema.org `sku` is the EAN | each product page embeds schema.org Product data; category lists load from `apishopv2.yerevan-city.am` (robots there has no rules) | collected: every product of every top-level category through `api/Product/GetByCategory` (owner's decision 2026-11-25, since its own imports can't be told apart) |
| Nor Zovq (zovq.am) | `www.zovq.am` disallows all; `zovq.am` has only content-signal comments | — | — | — | not used (conflicting robots) |
| Carrefour Armenia | `www.carrefour.am` answers "Unknown Carrefour Host" | — | — | — | no own online shop found |

Terms: Yerevan City's terms (§6.3) reserve the shop's content, design, text and graphics. Owner's
decision (2026-11-25): names and prices are stored for comparison only, never resold; images and
descriptions are not stored.

## Importers and producers (2026-11-25)

Owner's direction: importers/distributors and local producers (direct prices); supermarkets only for
goods they import themselves.

| Seller | Kind | robots.txt | Where the data is | Status |
|---|---|---|---|---|
| Food Depot (fooddepot.am) | importer | `Disallow:` (empty) on site and `api.fooddepot.am` | public product service `api/products?limit=100&page=N` (name, price, url_key) | collected: all ~2,800 products, 2 requests/s |
| Grand Candy (grandcandy.am) | producer | disallows /cart/, /login, /assets/, /compare/; categories allowed | category pages (with `?page=N&category_id=` paging) list name, pack size, price | collected: all categories in its sitemap |
| Narim (narim.am) | importer | `Disallow: /*?`, /catalog/, /checkout/ | category and brand pages list name and price; paging uses `?p=`, so first page only | collected: first page of each category/brand linked from the home page |
| SAS (sas.am) | supermarket, own imports | as above | import sections (`import*`) and own-brand sections (`sas_*`, `SASProduct`, `exclusiveassorti`, `markal`…) from its sitemap | collected: first page of 19 sections |
| Yerevan City | supermarket | as above | no country of origin or "own import" marker in its public data (country filter ignored by the product service) | all products collected (owner's decision), marked as supermarket |

Not usable: list.am (robots.txt disallows ClaudeBot; 403), menu.am (captcha), wildberries.am (498),
tashir.am and martinstar.am (`Disallow: /`). Most importers and producers publish no prices
(catalogue or "price on request"); they are listed with contacts on `web/suppliers.html`.

# Sources survey (2026-11-25)

Rule: a page is used only when robots.txt allows it; one request a second with the project user agent
`colombo-am-research/0.1 (+https://github.com/colombo-am)`; no browser-like headers. Only facts are
stored (name, pack size, price, unit price, barcode, link) — never images or descriptions.

| Shop | robots.txt | Prices without login | Barcode | Where the data is | Status |
|---|---|---|---|---|---|
| SAS (sas.am) | allows `/catalog/`; disallows `*/search/`, `/ajax/`, `*PAGEN*` (paging) | yes | no (internal "product code" only) | section pages list name, price and the shop's own price per kg/l/pcs (~25 per page, first page only because paging is disallowed) | collected: first page of 17 staple sections; terms (.docx) not read, owner chose to proceed |
| Yerevan City (yerevan-city.am) | `Allow: /`, product sitemaps | yes | yes — schema.org `sku` is the EAN | each product page embeds schema.org Product data; category lists load from `apishopv2.yerevan-city.am` (robots there has no rules) | collected: staple categories through the catalogue service `api/Product/GetByCategory` (200 per page, 2 requests/s, approved 2026-11-25); product-page parser kept for barcodes |
| Nor Zovq (zovq.am) | `www.zovq.am` disallows all; `zovq.am` has only content-signal comments | — | — | — | not used (conflicting robots) |
| Carrefour Armenia | `www.carrefour.am` answers "Unknown Carrefour Host" | — | — | — | no own online shop found |

Terms: Yerevan City's terms (§6.3) reserve the shop's content, design, text and graphics. Owner's
decision (2026-11-25): names and prices are stored for comparison only, never resold; images and
descriptions are not stored.

Importers and local manufacturers directory: not started; needs an official source (to be chosen).

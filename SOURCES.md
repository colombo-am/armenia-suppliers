# Sources survey (2026-11-25)

Rule: a page is used only when robots.txt allows it; one request a second with the project user agent
`colombo-am-research/0.1 (+https://github.com/colombo-am)`; no browser-like headers. Only facts are
stored (name, pack size, price, unit price, barcode, link) — never images or descriptions.

| Shop | robots.txt | Prices without login | Barcode | Where the data is | Status |
|---|---|---|---|---|---|
| SAS (sas.am) | allows `/catalog/`; disallows `*/search/`, `/ajax/`, `*PAGEN*` (paging) | yes | no (internal "product code" only) | section pages list name, price and the shop's own price per kg/l/pcs (~25 per page, first page only because paging is disallowed) | parser done (`parse_sas_section`); terms are a .docx, not read yet |
| Yerevan City (yerevan-city.am) | `Allow: /`, product sitemaps | yes | yes — schema.org `sku` is the EAN | each product page embeds schema.org Product data; category lists load from `apishopv2.yerevan-city.am` (robots there has no rules) | parser done for product pages (`parse_yerevan_city_product`); category API not used pending approval |
| Nor Zovq (zovq.am) | `www.zovq.am` disallows all; `zovq.am` has only content-signal comments | — | — | — | not used (conflicting robots) |
| Carrefour Armenia | `www.carrefour.am` answers "Unknown Carrefour Host" | — | — | — | no own online shop found |

Terms: Yerevan City's terms (§6.3) reserve the shop's content, design, text and graphics; prices and
product names are facts, but publishing them needs the owner's decision before anything goes public.

Importers and local manufacturers directory: not started; needs an official source (to be chosen).

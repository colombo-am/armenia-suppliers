---
name: sup-find
description: Find Armenian importers, distributors and local producers of everyday supermarket goods (food, drinks, household chemicals, hygiene, homeware, baby and pet goods) that a household can buy from directly, verify their contacts on their own sites, note whether they sell to private buyers, and add them to the supplier registry. Use for "find suppliers of <product/brand/aisle>", "who imports <brand> to Armenia", "where can I buy <product> directly", "which aisles have no supplier yet", or to grow the registry.
argument-hint: "[product | brand | aisle | supplier URL]   (none = fill the biggest gaps)"
---

# sup-find

Work from the `armenia-suppliers` folder. Read `LEARNINGS.md` first: it lists dead ends and what worked, so you don't redo them.

The registry is `web/data/suppliers.json`; the page `web/suppliers.html` shows it. Schema and validation are in `scraper/suppliers.ts`.

## Toolset (`node scraper/supplier_cli.ts …`, prints JSON)

| Command | Use |
|---|---|
| `validate` | Schema and duplicate check (same site host or same English name). Run it after every change. |
| `gaps` | Suppliers per aisle, how many of them sell to private buyers, and entries with no aisle. Start here when no target is given. |
| `leads [min] [category]` | Brands quoted in supermarket product names (Yerevan City and SAS data in `data/products.json`) that no registry entry names, with their top categories. For example, `leads 20 sausage`. Some quoted words are not brands (`«Բեկոն»`, `«Գունդ»`), so skip those. |
| `check <url>` | Reads robots.txt, then, if robots.txt allows both our user agent and ClaudeBot (karg.am, for one, shuts ClaudeBot out), reads the page. Reports whether the site is already in the registry, the phones, emails and contact/about links it finds, shop links (cart, checkout) and the number of prices it found. Two requests at most. |
| `add <file.json>` | Validates one entry or a list of entries and appends them. It stamps `checked` with today's date. It refuses the whole batch if anything is invalid. Write the file in the scratchpad, not in the repo. |

`npm run check` runs the typecheck and all tests. Run it when you change code.

## 1. Pick targets
- **Answer from the registry first.** For "where can I buy X", search `web/data/suppliers.json` (names, `sells`, `brands`, `aisles`) and give the matches, sellers to private buyers first. Search the web only when nothing fits or the user wants more.
- Importers and producers whose prices the search collects (`scraper/collect.ts` `SELLERS`) are registry entries too; when a new price source is added, add its seller to the registry.
- If the user gave a product, brand or aisle, use it. Otherwise run `gaps` and take the aisles with the fewest suppliers, then run `leads` for those aisles' categories.
- Supermarket aisles, with search terms (en / ru / hy):
  - dairy: milk, cheese, matsun / молочная продукция / կաթնամթերք
  - meat: sausage, meat processing / мясокомбинат, колбасы / մսամթերք, երշիկ
  - fish / рыба / ձուկ
  - produce: fruit, vegetables, dried fruit / сухофрукты / չիր, մրգեր
  - bakery: bread, lavash / хлебозавод / հացաբուլկեղեն
  - grocery: flour, grains, pasta, oil, spices, canned food / бакалея, консервы / պահածո, ձավարեղեն
  - sweets / кондитерская фабрика / հրուշակեղեն
  - snacks: chips, nuts, seeds / снеки, орехи / չիպս, ընկուզեղեն
  - frozen: dumplings, ice cream / замороженные / սառեցված, պաղպաղակ
  - drinks: water, juice, soft drinks / соки, вода / հյութ, ջուր
  - coffee-tea
  - alcohol: wine, brandy, beer / вино, коньяк, пиво / գինի, կոնյակ, գարեջուր
  - baby: diapers, baby food / детское питание, подгузники / մանկական
  - household: detergents, cleaning, paper / бытовая химия / կենցաղային քիմիա
  - hygiene: personal care, cosmetics / гигиена / հիգիենա
  - homeware: kitchenware, packaging, disposables / посуда / սպասք
  - pet: pet food / корм для животных / կենդանիների կեր

## 2. Find candidates (cheap first)
1. **Brand → own site.** For each `leads` brand, try `<brand>.am` (and `.com`) with `check`; it is the most productive method.
2. **Brand → importer.** Look at the brand owner's "where to buy" or "distributors" page. Then search the web for `"<brand>" дистрибьютор Армения`, `"<brand>" official distributor Armenia` and `"<brand>" ներմուծող`. Producers' own sites often name their distributor in Armenia.
3. **Aisle → producers.** Search in Armenian, Russian and English for producer lists in that aisle. Good places to look:
   - lists of trade-fair exhibitors (for example Armenia Expo and food fairs)
   - the members list of the manufacturers' union
   - "Made in Armenia" and export catalogues
   - news about factories opening
4. **Supermarket labels.** A product page that names its importer or producer is a lead. Read only pages that robots.txt allows (check them with `check`).
5. **Official registers (dairy, meat, fish, eggs, honey).** The Food Safety Inspection Body lists every operator allowed to produce, process or store animal-origin food (snund.gov.am/ռեեստր → two Google Sheets, fetched as `export?format=csv` / `pub?output=csv`; docs.google.com allows it). `scraper/registers.ts` parses both, drops removed operators and feed, joins them on the taxpayer number and leaves out companies already in the registry (`taxId`, or a full name match). Names are in Russian: never publish an Armenian name transliterated from them; take both names from the company's own site.
   Official Armenian names come from the state register: `scraper/eregister.ts` `lookup(taxId)` (e-register.moj.am; karg.am copies it but shuts out ClaudeBot, so never crawl karg.am). Drop companies the register marks as being wound up.
6. **Spyur, for websites only.** Spyur's sitemap (`/sitemap/comp/cm/en/N.xml`) has every company's English slug, so register names can be matched offline (`translit.ts` `matchScore`). A company page then shows its website under "Site", and its activity links (`business_directory/bd/<id>`) are category pages listing every company in that category, which is how to reach aisles the registers do not cover. Crawl-delay is 10 s; paginated listings and search are disallowed. Never take phones or emails from Spyur.
7. Compare every candidate with the registry by host (`check` reports `inRegistry`) and by name before you spend more time on it.

You can work on several aisles at once by giving each subagent its own aisle. Each subagent returns entries plus the dead ends it found. Merge them yourself, then run `add` once.

## 3. Verify each candidate (on its own site)
- Run `check` on the home page, then on the contact page it found. Take phones and emails **only from the company's own site**, never from directories or aggregators. A phone or email that `check` didn't find, but that you can see on the page, is fine to add.
- Decide `kind`. An `importer` imports or distributes; a `producer` makes the goods in Armenia. A shop that only resells goods is not a supplier, so skip it.
- **Sells to private buyers?** This is what the user cares about, because they buy for their home. Look for an online shop with a cart, a factory outlet or company stores, or a stated retail or minimum order. Record it as `retail: { public: true|false, shop?: <URL>, note?: { en, hy } }` (the terms as the site states them, in both languages). Leave `retail` out when the site doesn't say.
- `sells` is a short description in en and hy. Set `aisles` from the list above. Put the main brands in `brands`, each in its Latin spelling **and** its Armenian spelling as supermarkets write it (`"Nivea", "Նիվեա"`): `leads` matches the Armenian one, so a brand without it keeps showing up as a lead.

Entry shape (see the `Supplier` type in `scraper/suppliers.ts`):
```json
{"name": {"en": "…", "hy": "…"}, "kind": "importer", "sells": {"en": "…", "hy": "…"}, "aisles": ["grocery"],
 "brands": ["…"], "site": "https://…", "contact": "https://…/contacts", "phones": ["+374 …"], "emails": ["…"],
 "retail": {"public": true, "shop": "https://…", "note": {"en": "delivery in Yerevan, min. 10,000 ֏", "hy": "առաքում Երևանում, նվազագույնը՝ 10000 ֏"}}}
```

## 4. Add and check
Run `add <scratchpad>/new.json`, then `validate`. If a supplier is already listed, update its existing entry instead of adding a second one: add aisles, brands or retail info and bump `checked`.

## 5. Learn and report
- Append a dated entry to `LEARNINGS.md` with:
  - the targets you searched
  - what you added (count)
  - dead ends and why: robots.txt disallows the site, captcha, no contacts, site down, not a supplier
  - search queries that worked
- If a learning changes how the job should be done, update this file. Don't let LEARNINGS.md contradict it.
- Report to the user:
  - what you added, grouped by aisle, with the suppliers that sell to private buyers first
  - the aisles that are still empty
  - anything that needs their decision
- Don't commit or push unless the user asks.

## Rules
- Respect robots.txt (`check` enforces it). Send at most one request per second per host with the project user agent (`scraper/fetch.ts`). No logins, captchas or paywalls. Never switch to a browser-like user agent when a site answers 403: record it as a dead end.
- Don't use list.am (its robots.txt disallows us). Don't use menu.am (captcha). Don't use the Yerevan City JS-bundle API key.
- Store facts only: names, contacts, what they sell, retail terms. Don't store descriptions or images.
- Every contact must come from the supplier's own site, so a user calling it reaches the company.

# sup-find learnings

## 2026-11-30 (skill created; carried over from the price-search survey of 2026-11-25)
- Registry starts with 40 suppliers (23 importers, 17 producers), contacts checked 2026-11-25. Five vague entries have no aisle yet (Sunfood, Megafood, Aras Food, VAS Group, ARDIS): check their sites and tag them. No entry records retail terms yet.
- Empty aisles at start: meat, produce, bakery, snacks, frozen, baby, pet.
- Dead ends (from SOURCES.md / earlier runs): list.am (robots disallows ClaudeBot, 403), menu.am (captcha), wildberries.am (498), tashir.am and martinstar.am (`Disallow: /`), www.zovq.am (disallows all), spyur.am (scripted requests get empty results; ~115 importers seen there have no website, so they can't be verified on an own site).
- `leads` from Yerevan City product names: the top unmatched quoted brands were Alex (socks), Golden Rose (makeup), Athens/«Աթենք» (sausage), Artfood (canned), Brabantia (homeware), Roshen (sweets), Nivea, L'Oréal. «Բեկոն» and «Գունդ» are product words, not brands.
- Yerevan City's catalogue service gives no barcodes, so GS1 Armenia's prefix (485) can't be used to find local producers without reading every product page.

## 2026-11-30 (first run: empty aisles meat, frozen, bakery, produce, snacks, baby, pet; 4 parallel agents)
- Added 20 suppliers, plus Food Depot, Grand Candy and Narim (the price sources) → 60. Tagged the 5 vague entries; added retail info to VAS Group (own supermarkets) and SDM (online shop). Households' sellers per aisle now: meat 2, frozen 4, bakery 3, produce 2, baby 2, snacks 1.
- **Best method: domain guessing from `leads` brands** (`<brand>.am`, then `check`): found atenk.am, bayazet.am, picant.am, dandessert.am, gourmetlab.am, chirs.am, ibari.am. WebSearch mostly returns spyur.am/glovo/directories for Armenian companies.
- Spyur company profile pages (fetched one at a time) are useful only to learn a company's website; never as a contact source. Spyur category pages give names: `business_directory/bd/139` (ice cream), `bd/553` (frozen dumplings), `bd/alpha/339` and `alpha/342` (sausage).
- Brand → distributor works for niche brands (HiPP's own site names Natali Pharm) but not for mass brands: no Armenian distributor with its own site was found for Pampers, Huggies, Nutricia, Lay's, Pringles, Royal Canin, Purina, Whiskas, Pedigree.
- Many sites hide emails behind Cloudflare; decoding the page's own obfuscated address is fine (it is on the company's site).
- Dead ends: luma.am and martinstar.am (robots disallow), nairiland.am (403 to our user agent — don't retry with another user agent), bacon.am, biella.am, araxpf.am (no answer), haf-haf.am (expired TLS certificate; best pet lead), animalzone.am, vetpoint.am, dreamvet.am, chirshouse.am, sateni.am, VivaPharm (robots unreadable), regulus.am (bot check), pinkberry.am (empty page), freshfrozen.am (template).
- Same-name traps: donos.am (IT firm), gandzasar.am (monastery), hovash.am (roofing), festa.am, tonir.am, arevik.am.
- Not suppliers (retailers/marketplaces), skipped: zoovet.am, mrger.am, bebe.am, byking, berqahavaq, gazar.am, farmerup.am.
- Still empty or thin: pet 0, fish 1, homeware 2; no fresh fruit/vegetable grower or importer with a usable site; no Sevan bread factory site.
- Open checks: Marianna may make frozen dumplings and chicken (frozen aisle?); Arge Business may distribute Pampers (only spyur says so); Megafood and ARDIS brands are Latin only.

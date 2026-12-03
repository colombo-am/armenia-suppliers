/**
 * Search-engine and LLM files for the published site: head tags (canonical, hreflang, Open Graph,
 * JSON-LD) and a no-JavaScript summary in the two pages, sitemap.xml, llms.txt, llms-full.txt and the
 * IndexNow key file; plus the IndexNow ping after a deploy.
 *
 * Usage (from the Pages workflow, after the site files are copied into site/):
 *   node scraper/seo.ts site [dir]        write the files into dir (default site)
 *   node scraper/seo.ts indexnow [dir]    send the sitemap's pages to IndexNow
 *
 * `SITE_URL` overrides the public address. Supplier text comes from scraped pages, so every value is escaped.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Registry, Supplier } from "./suppliers.ts";

export const DEFAULT_SITE_URL = "https://colombo-am.github.io/armenia-suppliers/";
/** IndexNow key (public by design), served as `<key>.txt` at the site root. */
export const INDEXNOW_KEY = "7177f1fb25c8719e4a63f904132c548a";
const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
/** A fresh deploy's key file can take a minute to reach every Pages edge; IndexNow answers 403 until then. */
const INDEXNOW_ATTEMPTS = 4;
const INDEXNOW_RETRY_MS = 30_000;
const PAGES = ["index.html", "suppliers.html"] as const;
export type Page = (typeof PAGES)[number];

/** Escape text for HTML element content and quoted attribute values. */
export function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** JSON for a `<script type="application/ld+json">` block; `<` is escaped so no value can close the script. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** The site URL with exactly one trailing slash. */
export function siteUrl(raw: string | undefined): string {
  const url = new URL(raw?.trim() || DEFAULT_SITE_URL);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error(`SITE_URL must be http(s): ${raw}`);
  return url.href.replace(/\/*$/, "/");
}

/** Only http(s) links are published; anything else (javascript:, data:) is dropped. */
export function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

/** Public address of one page; the price search (index.html) is the site root. */
const pageUrl = (page: Page, site: string) => (page === "index.html" ? site : site + page);

/** schema.org Organization for one supplier, from its own-site facts. */
function organizationLd(s: Supplier) {
  const url = safeHref(s.site);
  return {
    "@type": "Organization", name: s.name.en, alternateName: s.name.hy !== s.name.en ? s.name.hy : undefined, url: url ?? undefined,
    description: s.sells.en, telephone: s.phones[0], email: s.emails[0], address: { "@type": "PostalAddress", addressCountry: "AM" },
  };
}

/** WebSite + Dataset JSON-LD for the price search, ItemList of suppliers for the supplier list. */
export function pageLd(page: Page, reg: Registry, products: number, site: string): unknown[] {
  const website = { "@context": "https://schema.org", "@type": "WebSite", name: "Armenian suppliers", url: site, inLanguage: ["hy", "en"] };
  if (page === "suppliers.html") {
    return [website, {
      "@context": "https://schema.org", "@type": "ItemList", name: "Armenian producers and importers of everyday goods",
      url: pageUrl(page, site), numberOfItems: reg.suppliers.length,
      itemListElement: reg.suppliers.map((s, i) => ({ "@type": "ListItem", position: i + 1, item: organizationLd(s) })),
    }];
  }
  return [website, {
    "@context": "https://schema.org", "@type": "Dataset", name: "Prices from Armenian producers, importers and supermarkets",
    description: `${products} product prices published by Armenian producers, importers and supermarkets, each linked to the seller's own page, plus ${reg.suppliers.length} suppliers with contacts checked on their own websites.`,
    url: site, license: "https://creativecommons.org/licenses/by/4.0/", isAccessibleForFree: true, dateModified: reg.checked,
    creator: { "@type": "Organization", name: "Colombo", url: "https://colombo-am.github.io/" }, spatialCoverage: { "@type": "Place", name: "Armenia" },
    distribution: [
      { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${site}data/products.json` },
      { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${site}data/suppliers.json` },
    ],
  }];
}

/** Canonical, hreflang pairs (Armenian default, `?lang=en`), Open Graph and JSON-LD for one page. */
export function headTags(page: Page, reg: Registry, products: number, site: string, description: string): string {
  const url = pageUrl(page, site);
  return [
    `<link rel="canonical" href="${esc(url)}">`,
    `<link rel="alternate" hreflang="hy" href="${esc(url)}">`,
    `<link rel="alternate" hreflang="en" href="${esc(`${url}?lang=en`)}">`,
    `<link rel="alternate" hreflang="x-default" href="${esc(url)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Armenian suppliers">`,
    `<meta property="og:title" content="Armenian suppliers">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<script type="application/ld+json">${jsonLd(pageLd(page, reg, products, site))}</script>`,
  ].map((t) => `  ${t}`).join("\n");
}

/** One plain line per supplier for the no-JavaScript summary. */
function supplierItem(s: Supplier): string {
  const url = safeHref(s.site);
  const name = url ? `<a href="${esc(url)}" rel="noopener">${esc(s.name.en)}</a>` : esc(s.name.en);
  const shop = s.retail?.public ? " · sells to households" : "";
  return `      <li>${name} <span lang="hy">${esc(s.name.hy)}</span> (${esc(s.kind)}): ${esc(s.sells.en)}${shop}</li>`;
}

/** Text for readers without JavaScript (most LLM crawlers): what the page holds and where the data is. */
export function noscriptSummary(page: Page, reg: Registry, products: number): string {
  const data = `<a href="data/suppliers.json">suppliers.json</a> and <a href="data/products.json">products.json</a> (CC BY 4.0)`;
  const inner = page === "suppliers.html"
    ? `    <h2>Armenian producers and importers</h2>
    <p>${reg.suppliers.length} suppliers of everyday goods, contacts checked on their own websites (${esc(reg.checked)}). Data: ${data}.</p>
    <ul>
${reg.suppliers.map(supplierItem).join("\n")}
    </ul>`
    : `    <h2>Prices from producers and importers</h2>
    <p>Search ${products} prices published by Armenian producers, importers and supermarkets, each linked to the seller's own page. The search needs JavaScript; see the <a href="suppliers.html">supplier list</a> and the data: ${data}.</p>`;
  return `  <noscript><section class="noscript-summary">\n${inner}\n  </section></noscript>`;
}

/** The page's existing meta description (kept as written), or "". */
export function metaDescription(html: string): string {
  return /<meta name="description" content="([^"]*)">/i.exec(html)?.[1] ?? "";
}

/** Insert head tags before `</head>` and the no-JS summary right after `<body…>`; fails if either is missing. */
export function injectSeo(html: string, head: string, body: string): string {
  if (!/<\/head>/i.test(html) || !/<body[^>]*>/i.test(html)) throw new Error("page has no </head> or <body>");
  return html.replace(/<\/head>/i, `${head}\n</head>`).replace(/<body[^>]*>/i, (m) => `${m}\n${body}`);
}

/** sitemap.xml for the two pages. */
export function sitemap(reg: Registry, site: string): string {
  const lastmod = /^\d{4}-\d{2}-\d{2}$/.test(reg.checked) ? `<lastmod>${reg.checked}</lastmod>` : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.map((p) => `  <url><loc>${esc(pageUrl(p, site))}</loc>${lastmod}</url>`).join("\n")}
</urlset>
`;
}

/** llms.txt (llmstxt.org): what the site is and links to the pages and data. */
export function llmsTxt(reg: Registry, products: number, site: string): string {
  return `# Armenian suppliers

> Armenian producers and importers of everyday supermarket goods (${reg.suppliers.length} suppliers, contacts checked on their own websites, ${reg.checked}), and a search over ${products} prices they and supermarkets publish, each linked to the seller's own page. Open data under CC BY 4.0 by Colombo.

The pages need JavaScript; the data files and llms-full.txt do not.

## Pages
- [Supplier list](${site}suppliers.html): by aisle, with phones, emails, online shops and whether they sell to households ([English](${site}suppliers.html?lang=en))
- [Price search](${site}): prices from producers, importers and supermarkets ([English](${site}?lang=en))

## Data
- [suppliers.json](${site}data/suppliers.json): the supplier registry
- [products.json](${site}data/products.json): the collected prices
- [All suppliers as text](${site}llms-full.txt): one line per supplier

## Optional
- [Source code](https://github.com/colombo-am/armenia-suppliers)
- [Colombo open data projects](https://colombo-am.github.io/)
`;
}

/** llms-full.txt: one Markdown line of facts per supplier, sorted by name. */
export function llmsFullTxt(reg: Registry): string {
  const lines = [...reg.suppliers].sort((a, b) => a.name.en.localeCompare(b.name.en)).map((s) => {
    const facts = [`${s.kind}`, s.aisles?.length ? `aisles: ${s.aisles.join(", ")}` : null, s.brands?.length ? `brands: ${s.brands.join(", ")}` : null,
      s.phones.length ? `phone: ${s.phones.join(", ")}` : null, s.emails.length ? `email: ${s.emails.join(", ")}` : null,
      s.retail ? (s.retail.public ? `sells to households${safeHref(s.retail.shop) ? ` (${safeHref(s.retail.shop)})` : ""}` : "does not sell to households") : null]
      .filter(Boolean).join("; ");
    const url = safeHref(s.site);
    return `- ${url ? `[${s.name.en.replace(/[[\]]/g, "")}](${url})` : s.name.en} (${s.name.hy}): ${s.sells.en} — ${facts}`;
  });
  return `# Armenian suppliers — all suppliers

Contacts checked on each supplier's own website (${reg.checked}). Licence CC BY 4.0, credit "Colombo — Armenian suppliers".

${lines.join("\n")}
`;
}

/** The page addresses listed in a sitemap.xml. */
export function sitemapUrls(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.replace(/&#38;/g, "&"));
}

/** IndexNow request body for every sitemap page under the site (the key file sits at the site root). */
export function indexNowBody(xml: string, site: string) {
  const urlList = sitemapUrls(xml).filter((u) => u.startsWith(site));
  if (!urlList.length) throw new Error("sitemap lists no pages under the site URL");
  return { host: new URL(site).host, key: INDEXNOW_KEY, keyLocation: `${site}${INDEXNOW_KEY}.txt`, urlList };
}

/** Write the SEO files into a copied site directory; returns the number of files written or changed. */
export function writeSite(dir: string, site: string): number {
  const reg = JSON.parse(readFileSync(join(dir, "data", "suppliers.json"), "utf8")) as Registry;
  const products = (JSON.parse(readFileSync(join(dir, "data", "products.json"), "utf8")) as { products: unknown[] }).products.length;
  for (const page of PAGES) {
    const path = join(dir, page);
    const html = readFileSync(path, "utf8");
    writeFileSync(path, injectSeo(html, headTags(page, reg, products, site, metaDescription(html)), noscriptSummary(page, reg, products)), "utf8");
  }
  const files: [string, string][] = [["sitemap.xml", sitemap(reg, site)], ["llms.txt", llmsTxt(reg, products, site)],
    ["llms-full.txt", llmsFullTxt(reg)], [`${INDEXNOW_KEY}.txt`, INDEXNOW_KEY]];
  for (const [name, content] of files) writeFileSync(join(dir, name), content, "utf8");
  return PAGES.length + files.length;
}

/** Send the sitemap's pages to IndexNow, retrying while the new key file propagates; true when accepted. */
export async function pingIndexNow(dir: string, site: string): Promise<boolean> {
  const body = indexNowBody(readFileSync(join(dir, "sitemap.xml"), "utf8"), site);
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    console.log(`IndexNow: ${res.status} for ${body.urlList.length} pages (attempt ${attempt})`);
    if (res.status === 200 || res.status === 202) return true;
    if (res.status !== 403 || attempt === INDEXNOW_ATTEMPTS) return false;
    await new Promise((r) => setTimeout(r, INDEXNOW_RETRY_MS));
  }
}

async function main(argv: string[]): Promise<number> {
  const [cmd, dir = "site"] = argv;
  try {
    const site = siteUrl(process.env.SITE_URL);
    if (cmd === "site") {
      console.log(`${dir}: ${writeSite(dir, site)} SEO files written for ${site}`);
      return 0;
    }
    if (cmd === "indexnow") return (await pingIndexNow(dir, site)) ? 0 : 1;
    process.stderr.write("usage: seo.ts site|indexnow [dir]\n");
    return 2;
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : e}\n`);
    return 1;
  }
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));

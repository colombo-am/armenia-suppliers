/**
 * Collect prices from importers and producers (and supermarkets) into one product list.
 *
 * Sources (see SOURCES.md):
 * - Food Depot (importer): every product, through its shop's product service, 100 per page.
 * - Grand Candy (producer): product cards on every page of each category listed in its sitemap.
 * - Narim (importer): the first page of every category and brand page linked from its home page.
 * - SAS (supermarket, own imports and own brands only): the first page of its import and SAS-brand
 *   catalogue sections (robots.txt disallows paging).
 * - Yerevan City (supermarket): every product of every top-level category, through its catalogue
 *   service (200 per page).
 *
 * Writes `data/products.json` (by source, with `fetched_at`) and `web/data/products.json`, the
 * flat list the search page loads. A source that fails keeps an `error` entry instead of products.
 *
 * CLI:
 *     node scraper/collect.ts
 */
import { fileURLToPath } from "node:url";
import * as fetch from "./fetch.ts";
import * as shops from "./shops.ts";
import type { Item, YerevanCityRaw } from "./shops.ts";
import * as sources from "./sources.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = `${ROOT}data/products.json`;
const WEB_OUT = `${ROOT}web/data/products.json`;
const FOOD_DEPOT_API = "https://api.fooddepot.am/api/products";
const YC_API = "https://apishopv2.yerevan-city.am/api";
const YC_PAGE_SIZE = 200;
/** SAS import sections and SAS own-brand sections (from its sitemap-custom-catalog-sections.xml) */
export const SAS_SECTIONS = ["import", "importnoe", "importnoe_pivo", "importnyy_syr", "importnyy_konyak_brendi", "import_morozenoe",
  "importseafood", "import_vino", "fruitsimport", "exclusiveassorti", "markal", "sas_home", "sas_sweet",
  "sas_product", "SASProduct", "sasprodd", "sasproductmeatseafood", "meatsas", "fishsasprod"];

export interface Seller { name: string; kind: string; site: string }
export const SELLERS: Record<string, Seller> = {
  fooddepot: { name: "Food Depot", kind: "importer", site: "https://fooddepot.am" },
  grandcandy: { name: "Grand Candy", kind: "producer", site: "https://grandcandy.am" },
  narim: { name: "Narim", kind: "importer", site: "https://www.narim.am" },
  sas: { name: "SAS", kind: "supermarket-import", site: "https://www.sas.am" },
  yerevancity: { name: "Yerevan City", kind: "supermarket", site: "https://yerevan-city.am" },
};
fetch.INTERVALS["api.fooddepot.am"] = 0.5;
fetch.INTERVALS["apishopv2.yerevan-city.am"] = 0.5;

/** Page text, or "" when the page is gone (404). */
async function getOrEmpty(url: string): Promise<string> {
  try {
    return await fetch.request(url);
  } catch (e) {
    if (e instanceof fetch.HTTPError && e.status === 404) return "";
    throw e;
  }
}

/** Every Food Depot product with a price. */
export async function foodDepot(): Promise<Item[]> {
  const out: Item[] = [];
  for (let page = 1, last = 1; page <= last; page++) {
    const [items, lastPage] = sources.parseFoodDepot(JSON.parse(await fetch.request(`${FOOD_DEPOT_API}?limit=100&page=${page}&locale=hy`)));
    out.push(...items);
    last = lastPage;
  }
  return out;
}

/** Products on every Grand Candy category page. */
export async function grandCandy(): Promise<Item[]> {
  const out: Item[] = [];
  for (const url of sources.grandCandyCategories(await fetch.request(`${sources.GRAND_CANDY}/sitemap.xml`))) {
    const category = url.replace(/\/+$/u, "").split("/").at(-1)!;
    const first = await getOrEmpty(url);
    out.push(...sources.parseGrandCandy(first, category));
    for (const next of sources.grandCandyPages(first, url)) out.push(...sources.parseGrandCandy(await getOrEmpty(next), category));
  }
  return out;
}

/** Products on the first page of every Narim category and brand page. */
export async function narim(): Promise<Item[]> {
  const prefix = `${sources.NARIM}/am/`;
  const out: Item[] = [];
  for (const url of sources.narimCategories(await fetch.request(prefix))) {
    const category = url.slice(url.startsWith(prefix) ? prefix.length : 0).replace(/\.html$/u, "");
    out.push(...sources.parseNarim(await getOrEmpty(url), category));
  }
  return out;
}

/** Products on the first page of SAS's import and own-brand sections. */
export async function sas(): Promise<Item[]> {
  const out: Item[] = [];
  for (const slug of SAS_SECTIONS) {
    for (const item of shops.parseSasSection(await getOrEmpty(`${shops.SAS}/en/catalog/${slug}/`))) {
      out.push({ ...item, source: "sas", category: slug });
    }
  }
  return out;
}

/** `data` of one Yerevan City catalogue-service answer; throws Unreadable unless it succeeded. */
async function ycPost<T>(path: string, body: object): Promise<T> {
  const doc = JSON.parse(await fetch.request(`${YC_API}/${path}`, { data: JSON.stringify(body), headers: { "Content-Type": "application/json" } }));
  if (!doc?.success) throw new fetch.Unreadable(`Yerevan City ${path}`);
  return doc.data as T;
}

/** Every product of every Yerevan City top-level category (custom, seasonal collections skipped). */
export async function yerevanCity(): Promise<Item[]> {
  const out: Item[] = [];
  const { categories } = await ycPost<{ categories: { id: number; isCustom?: boolean }[] }>("Category/GetParentCategories", {});
  for (const category of categories) {
    if (category.isCustom) continue;
    for (let page = 1, pages = 1; page <= pages; page++) {
      const data = await ycPost<{ pageCount?: number; list?: YerevanCityRaw[] }>("Product/GetByCategory",
        { categoryId: category.id, count: YC_PAGE_SIZE, page });
      pages = data.pageCount || 0;
      for (const item of shops.parseYerevanCityList(data.list ?? [])) out.push({ ...item, source: "yerevancity" });
    }
  }
  return out;
}

export const READERS: Record<string, () => Promise<Item[]>> = {
  fooddepot: foodDepot, grandcandy: grandCandy, narim, sas, yerevancity: yerevanCity,
};

export interface SourceResult { fetched_at: string; products: Item[]; error?: string }

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/u, "+00:00");
const byCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Read every source; one product per source id, sorted by name. */
export async function collect(readers = READERS): Promise<Record<string, SourceResult>> {
  const result: Record<string, SourceResult> = {};
  for (const [key, read] of Object.entries(readers)) {
    const started = nowIso();
    try {
      const items = [...new Map((await read()).map((i) => [i.id, i])).values()];
      result[key] = { fetched_at: started, products: items.sort((a, b) => byCodePoint(a.name, b.name)) };
    } catch (e) {
      result[key] = { fetched_at: started, error: e instanceof Error ? e.message : String(e), products: [] };
    }
  }
  return result;
}

export type Row = [string, string, number, number | null, string | null, string, string | null, string | null];

/** Longest start shared by every string (`""` for none). */
export function commonPrefix(values: string[]): string {
  if (!values.length) return "";
  let prefix = values[0]!;
  for (const v of values) while (!v.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return prefix;
}

/**
 * The search page's data: sellers and one flat, compact product list. Image addresses are stored
 * without their seller's shared start (`sellers[k].image_base`), which keeps the file small.
 */
export function forWeb(result: Record<string, SourceResult>) {
  const bases = Object.fromEntries(Object.entries(result).map(([k, r]) =>
    [k, commonPrefix(r.products.flatMap((p) => (p.image ? [p.image] : [])))]));
  const rows: Row[] = Object.entries(result).flatMap(([key, r]) => r.products.map((p): Row =>
    [key, p.name, p.price, p.unit_price?.[0] ?? null, p.unit_price?.[1] ?? null, p.url, p.category ?? null,
      p.image ? p.image.slice(bases[key]!.length) : null]));
  const sellers = Object.fromEntries(Object.entries(SELLERS).filter(([k]) => k in result)
    .map(([k, v]) => [k, { ...v, fetched_at: result[k]!.fetched_at, count: result[k]!.products.length, image_base: bases[k]! }]));
  return { fields: ["seller", "name", "price", "unit_price", "unit", "url", "category", "image"], sellers, products: rows };
}

async function main(): Promise<number> {
  const result = await collect();
  fetch.writeJson(OUT, result, 1);
  fetch.writeJson(WEB_OUT, forWeb(result));
  for (const [key, r] of Object.entries(result)) {
    console.log(`${key}: ${r.products.length} products${r.error ? ` (error: ${r.error})` : ""}`);
  }
  return Object.values(result).every((r) => !r.error) ? 0 : 1;
}

if (import.meta.main) process.exitCode = await main();

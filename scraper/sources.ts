/**
 * Parsers for importers and producers that publish prices (see SOURCES.md).
 *
 * Every parser returns items of one shape, so all sources can be searched together:
 * `{source, id, name, price, url, category, image, size, unit_price}`.
 *
 * - Food Depot (fooddepot.am, importer): its shop's public product service `api.fooddepot.am/api/products`.
 * - Grand Candy (grandcandy.am, producer): product cards on its category pages (name, pack size, price).
 * - Narim (narim.am, importer): product cards on its category and brand pages (first page only;
 *   robots.txt disallows query-string URLs, which its paging uses).
 */
import { decodeHTML } from "entities";
import { type Item, packSize, round, toNumber, unitPrice } from "./shops.ts";

export const FOOD_DEPOT = "https://fooddepot.am";
export const GRAND_CANDY = "https://grandcandy.am";
export const NARIM = "https://www.narim.am";
const GC_CARD = '<div class="product-cart ';
const GC_LINK = /<a href="(https:\/\/grandcandy\.am\/product\/[^"]+)"/u;
const GC_NAME = /product-cart-name[^>]*>([\s\S]*?)<\/p>/u;
const GC_IMAGE = /<img[^>]*data-src="(https:\/\/grandcandy\.am\/product_images\/[^"]+)"/u;
const GC_PRICE = /price-number price-single">\s*([\d\s,.]+)\s*</u;
const NR_CARD = "product-item-info";
const NR_LINK = /class="product-item-link"\s+href="([^"]+)">\s*([\s\S]*?)\s*<\/a>/u;
const NR_IMAGE = /<img class="product-image-photo"\s+src="([^"]+)"/u;
const NR_PRICE = /data-price-amount="([\d.]+)"\s+data-price-type="finalPrice"/u;
const NR_CATEGORY = /href="(https:\/\/www\.narim\.am\/am\/[\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)+\.html)"/gu;

const squash = (text: string) => text.replace(/\s+/gu, " ").trim();
const byCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function item(source: string, id: string, name: string, price: number, url: string, category: string | null, image: string | null): Item {
  const size = packSize(name);
  return { source, id, name, price: round(price, 2), url, category, image, size, unit_price: unitPrice(price, size) };
}

/** One product as Food Depot's `api/products` lists it (only the fields read here). */
interface FoodDepotRaw {
  id: number | string;
  name?: string | null;
  price?: string | number | null;
  special_price?: string | number | null;
  url_key?: string | null;
  base_image?: { medium_image_url?: string | null; small_image_url?: string | null } | null;
}

/** Products on one `api/products` page and the number of the last page. */
export function parseFoodDepot(doc: { data?: FoodDepotRaw[] | null; meta?: { last_page?: number | null } | null }): [Item[], number] {
  const out: Item[] = [];
  for (const raw of doc.data ?? []) {
    const name = (raw.name ?? "").trim(), price = raw.special_price || raw.price;
    if (!name || !price || Number(price) <= 0) continue;
    const url = raw.url_key ? `${FOOD_DEPOT}/shop/products/${raw.url_key}` : FOOD_DEPOT;
    const image = raw.base_image?.medium_image_url || raw.base_image?.small_image_url || null;
    out.push(item("fooddepot", String(raw.id), name, Number(price), url, null, image));
  }
  return [out, Math.trunc(Number(doc.meta?.last_page ?? 0)) || 0];
}

/** Product cards on one Grand Candy listing page; the pack size printed under the name is kept in it. */
export function parseGrandCandy(page: string, category: string | null = null): Item[] {
  const out: Item[] = [];
  for (const card of page.split(GC_CARD).slice(1)) {
    const link = GC_LINK.exec(card), name = GC_NAME.exec(card), price = GC_PRICE.exec(card);
    if (!(link && name && price)) continue;
    const text = squash(decodeHTML(name[1]!.replace(/<[^>]+>/gu, " ")));
    const url = link[1]!.replace(/\/+$/u, "");
    out.push(item("grandcandy", url.split("/").at(-1)!, text, toNumber(price[1]!), url, category, GC_IMAGE.exec(card)?.[1] ?? null));
  }
  return out;
}

/** Further pages of one Grand Candy category (`?page=N&category_id=..` links), in page order. */
export function grandCandyPages(page: string, url: string): string[] {
  const base = url.replace(/\/+$/u, "");
  const escaped = base.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const found = new Map<string, [number, string]>();
  for (const m of page.matchAll(new RegExp(`${escaped}\\?page=(\\d+)&(?:amp;)?category_id=(\\d+)`, "gu"))) {
    found.set(`${m[1]}|${m[2]}`, [Number(m[1]), m[2]!]);
  }
  return [...found.values()].sort((a, b) => a[0] - b[0]).filter(([n]) => n !== 1)
    .map(([n, c]) => `${base}?page=${n}&category_id=${c}`);
}

/** Category page addresses listed in Grand Candy's sitemap. */
export function grandCandyCategories(sitemap: string): string[] {
  const found = sitemap.matchAll(/<loc>\s*(https:\/\/grandcandy\.am\/product-category\/[^<\s]+?)\s*<\/loc>/gu);
  return [...new Set([...found].map((m) => m[1]!.replace(/\/+$/u, "") + "/"))].sort(byCodePoint);
}

/** Product cards on one Narim listing page (each card appears once per id). */
export function parseNarim(page: string, category: string | null = null): Item[] {
  const out: Item[] = [];
  const seen = new Set<string>();
  for (const card of page.split(NR_CARD).slice(1)) {
    const link = NR_LINK.exec(card), price = NR_PRICE.exec(card);
    if (!(link && price) || seen.has(link[1]!)) continue;
    seen.add(link[1]!);
    const id = link[1]!.split("/").at(-1)!.replace(/\.html$/u, "");
    out.push(item("narim", id, squash(decodeHTML(link[2]!)), Number(price[1]), link[1]!, category, NR_IMAGE.exec(card)?.[1] ?? null));
  }
  return out;
}

/** Category and brand listing addresses linked from Narim's home page (no query strings). */
export function narimCategories(home: string): string[] {
  return [...new Set([...home.matchAll(NR_CATEGORY)].map((m) => m[1]!))].sort(byCodePoint);
}

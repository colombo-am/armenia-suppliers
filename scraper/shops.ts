/**
 * Parsers for Armenian supermarkets that publish prices on their own sites (see SOURCES.md).
 *
 * Only facts are kept per product: name, pack size, price, unit price, barcode when the shop shows one,
 * the product page address and the address of the shop's own product image (linked, never copied).
 * Descriptions are never stored.
 *
 * - SAS (sas.am): a catalogue section page lists each product's name, price and the shop's own price
 *   per kg / l / piece. No barcode is shown.
 * - Yerevan City (yerevan-city.am): its catalogue pages list products through the shop's own JSON
 *   service (`api/Product/GetByCategory`): name, price, discounted price, sold-by-kg flag. Every
 *   product page also embeds schema.org `Product` data whose `sku` is the EAN barcode.
 */
import { decodeHTML } from "entities";

/** Pack size or unit price in base units: `[amount, "kg" | "l" | "pcs"]`. */
export type Amount = [number, string];

export interface Item {
  source?: string;
  shop?: string;
  id: string;
  name: string;
  price: number;
  url: string;
  category?: string | null;
  regular_price?: number;
  barcode?: string | null;
  /** Address of the seller's own product image, shown by linking to it. */
  image?: string | null;
  size: Amount | null;
  unit_price: Amount | null;
}

export const SAS = "https://www.sas.am";
const SAS_SPLIT = '<a class="product__cover-link" href="';
const SAS_PATH = /^(\/en\/catalog\/[\p{L}\p{N}_-]+\/(\d+)\/)"/u;
const SAS_NAME = /class="product__name[^"]*">([^<]+)<\/div>/u;
const SAS_PRICE = /class="price__text">([\d\s]+)<span class="price__currency">AMD<\/span>/u;
const SAS_IMAGE = /<img[^>]*class="[^"]*product__image[^"]*"[^>]*src="(\/[^"]+)"/u;
/** Lazy cards keep the image in a `v-picture` element's `:sources` JSON (slashes escaped). */
const SAS_LAZY_IMAGE = /<v-picture[^>]*:sources="\{"small":"((?:\\\/|[^"\\])+)"/u;
const SAS_PER = /class="card__kg-price">\s*([\d\s.,]+?)\s*<span class="price__currency">\s*AMD\/1?\s*([\p{L}\p{N}_]+)\s*<\/span>/u;
const LD = /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gu;
const UNITS = "կգ|գր?|լ|մլ|kg|g|gr|l|ml|pcs|հատ|հտ";
const SIZE = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNITS})(?![\\p{L}\\p{N}_])`, "giu");
const SHARED_UNIT = /(\d+(?:[.,]\d+)?)\s*±\s*\d+(?:[.,]\d+)?\s*(կգ|գր?|kg|g|gr)/giu;
const TOLERANCE = /\s*±\s*\d+(?:[.,]\d+)?\s*(?:%|կգ|գր?|kg|g|gr)?/giu;
const UNIT: Record<string, [string, number]> = {
  "կգ": ["kg", 1], kg: ["kg", 1], "գ": ["kg", 0.001], "գր": ["kg", 0.001], g: ["kg", 0.001],
  gr: ["kg", 0.001], "լ": ["l", 1], l: ["l", 1], "մլ": ["l", 0.001], ml: ["l", 0.001],
  pcs: ["pcs", 1], "հատ": ["pcs", 1], "հտ": ["pcs", 1],
};

/**
 * `x` rounded to `digits` decimals like Python's `round`: exact ties go to the even digit
 * (`round(748.125, 2)` -> 748.12), everything else to the nearest.
 */
export function round(x: number, digits: number): number {
  const exact = Math.abs(x).toFixed(100);
  const point = exact.indexOf(".");
  const rest = exact.slice(point + 1 + digits);
  if (!/^50*$/u.test(rest)) return Number(x.toFixed(digits));
  const kept = exact.slice(0, point + 1 + digits).replace(/\.$/u, "");
  const lastDigit = Number(kept.at(-1));
  const down = Number(kept);
  const value = lastDigit % 2 === 0 ? down : down + 10 ** -digits;
  return Math.sign(x) * Number(value.toFixed(digits));
}

/** A number written with spaces as thousands separators and a comma or dot as decimal point. */
export function toNumber(text: string): number {
  return Number(text.replace(/\s/gu, "").replaceAll(",", "."));
}

/**
 * Pack size in base units from a product name: `packSize("Milk 750ml")` -> `[0.75, "l"]`; null if absent.
 *
 * The last size in the name wins ("2 x 500ml" style multipacks are not multiplied and give 0.5 l);
 * weight tolerances ("500±10գր") are ignored.
 */
export function packSize(name: string): Amount | null {
  const text = name.replaceAll("․", ".").replace(SHARED_UNIT, "$1$2").replace(TOLERANCE, "");
  const found = [...text.matchAll(SIZE)].at(-1);
  if (!found) return null;
  const [base, factor] = UNIT[found[2]!.toLowerCase()]!;
  return [round(toNumber(found[1]!) * factor, 6), base];
}

/** Price per kg / l / piece, or null when the pack size is unknown or zero. */
export function unitPrice(price: number, size: Amount | null): Amount | null {
  if (!size || size[0] <= 0) return null;
  return [round(price / size[0], 2), size[1]];
}

/** Products on one SAS catalogue section page (first page only). */
export function parseSasSection(page: string): Item[] {
  const out: Item[] = [];
  for (const card of page.split(SAS_SPLIT).slice(1).map(decodeHTML)) {
    const path = SAS_PATH.exec(card), name = SAS_NAME.exec(card), price = SAS_PRICE.exec(card);
    if (!(path && name && price)) continue;
    const title = name[1]!.replace(/\s+/gu, " ").trim();
    const size = packSize(title);
    const amount = toNumber(price[1]!);
    const per = SAS_PER.exec(card);
    const image = (SAS_IMAGE.exec(card) ?? SAS_LAZY_IMAGE.exec(card))?.[1]?.replaceAll("\\/", "/");
    out.push({
      shop: "sas", id: path[2]!, name: title, price: amount, url: SAS + path[1], barcode: null, size,
      image: image ? SAS + image : null,
      unit_price: per ? [round(toNumber(per[1]!), 2), per[2]!.toLowerCase()] : unitPrice(amount, size),
    });
  }
  return out;
}

export const YEREVAN_CITY = "https://yerevan-city.am";

/** One product as Yerevan City's `GetByCategory` service lists it (only the fields read here). */
export interface YerevanCityRaw {
  id: number | string;
  name?: string | null;
  price?: number | null;
  discountedPrice?: number | null;
  isKilogram?: boolean;
  categoryName?: string | null;
  photo?: string | null;
}

/**
 * Products from one `GetByCategory` answer; the discounted price is the price when there is one.
 * Products sold by weight (`isKilogram`) are priced per kg.
 */
export function parseYerevanCityList(items: YerevanCityRaw[]): Item[] {
  const out: Item[] = [];
  for (const raw of items) {
    const name = (raw.name ?? "").trim(), regular = raw.price;
    if (!name || !regular) continue;
    const price = round(Number(raw.discountedPrice || regular), 2);
    const size: Amount | null = raw.isKilogram ? [1.0, "kg"] : packSize(name);
    out.push({
      shop: "yerevan-city", id: String(raw.id), name, price, regular_price: round(Number(regular), 2),
      category: raw.categoryName ?? null, url: `${YEREVAN_CITY}/shop/product-details/${raw.id}`, barcode: null,
      image: raw.photo || null,
      size, unit_price: unitPrice(price, size),
    });
  }
  return out;
}

/** The product on one Yerevan City product page, from its schema.org data; null when absent or priceless. */
export function parseYerevanCityProduct(page: string, url: string): Item | null {
  for (const [, block] of page.matchAll(LD)) {
    let data: unknown;
    try {
      data = JSON.parse(block!);
    } catch {
      continue;
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) continue;
    const product = data as { "@type"?: string; name?: string; sku?: unknown; offers?: { price?: number | null; priceCurrency?: string } };
    if (product["@type"] !== "Product") continue;
    const offer = product.offers ?? {};
    if (offer.price == null || (offer.priceCurrency ?? "AMD") !== "AMD") return null;
    const name = (product.name ?? "").trim();
    const sku = String(product.sku ?? "").trim();
    const price = round(Number(offer.price), 2);
    const size = packSize(name);
    return {
      shop: "yerevan-city", id: url.replace(/\/+$/u, "").split("/").at(-1)!, name, price, url,
      barcode: /^(\d{8}|\d{12,14})$/u.test(sku) ? sku : null, size, unit_price: unitPrice(price, size),
    };
  }
  return null;
}

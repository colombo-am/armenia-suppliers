/** Search over the product list: no DOM, so it runs (and is tested) under Node too. */

export type Kind = "importer" | "producer" | "supermarket";
export type Sort = "unit" | "price" | "name";

export interface Seller { name: string; kind: string; site: string; fetched_at: string; count: number; image_base?: string }
export interface Data { fields: string[]; sellers: Record<string, Seller>; products: unknown[][] }

export interface Product {
  seller: string;
  name: string;
  price: number;
  unit_price: number | null;
  unit: string | null;
  url: string;
  category: string | null;
  /** Full address of the seller's product image, or null. */
  image: string | null;
  kind: Kind;
  /** Normalised name, seller and category, matched against the query. */
  text: string;
}

export interface Query { q: string; kind: Kind | ""; seller: string; sort: Sort }

/** The filter group a seller belongs to: a supermarket's own imports count as supermarket. */
export const kindOf = (sellerKind: string): Kind => (sellerKind === "importer" || sellerKind === "producer" ? sellerKind : "supermarket");

/** Lower case, "և" spelled "եվ", quotes and punctuation dropped, so «Դիլի», "Dili" and Դիլի-ն all match. */
export function normalize(text: string): string {
  return text.toLocaleLowerCase("hy").replaceAll("և", "եվ").replace(/[«»“”„"'`’.,:;()[\]{}!?/\\|-]+/gu, " ");
}

export const words = (query: string): string[] => normalize(query).split(/\s+/u).filter(Boolean);

/** Rows of the compact JSON as products, keyed by its `fields` list. */
export function load(data: Data): Product[] {
  const at = Object.fromEntries(data.fields.map((f, i) => [f, i]));
  return data.products.map((row) => {
    const get = (f: string) => row[at[f]!] as never;
    const seller = data.sellers[get("seller") as string];
    const p = { seller: get("seller"), name: get("name"), price: get("price"), unit_price: get("unit_price"), unit: get("unit"),
      url: get("url"), category: get("category") } as Omit<Product, "kind" | "text" | "image">;
    const image = at.image === undefined ? null : (row[at.image] as string | null);
    return { ...p, image: image == null ? null : (seller?.image_base ?? "") + image, kind: kindOf(seller?.kind ?? ""), text: normalize(`${p.name} ${seller?.name ?? ""} ${p.category ?? ""}`) };
  });
}

/** Weight and volume prices compare first, then per-piece prices, then products without a pack size. */
const UNIT_RANK: Record<string, number> = { kg: 0, l: 1, pcs: 2 };
const unitRank = (p: Product) => (p.unit_price == null ? 3 : UNIT_RANK[p.unit ?? ""] ?? 2);

const ORDER: Record<Sort, (a: Product, b: Product) => number> = {
  unit: (a, b) => unitRank(a) - unitRank(b) || (a.unit_price ?? 0) - (b.unit_price ?? 0) || a.price - b.price,
  price: (a, b) => a.price - b.price,
  name: (a, b) => a.name.localeCompare(b.name, "hy"),
};

/** Products matching every word of the query and the kind/seller filters, in the chosen order. */
export function search(products: Product[], query: Query): Product[] {
  const ws = words(query.q);
  return products
    .filter((p) => (!query.kind || p.kind === query.kind) && (!query.seller || p.seller === query.seller) && ws.every((w) => p.text.includes(w)))
    .sort(ORDER[query.sort]);
}

/** Number of matching products per kind and per seller, ignoring the kind/seller filters themselves. */
export function facets(products: Product[], q: string): { kinds: Record<string, number>; sellers: Record<string, number> } {
  const ws = words(q);
  const kinds: Record<string, number> = {}, sellers: Record<string, number> = {};
  for (const p of products) {
    if (!ws.every((w) => p.text.includes(w))) continue;
    kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
    sellers[p.seller] = (sellers[p.seller] ?? 0) + 1;
  }
  return { kinds, sellers };
}

/**
 * `text` cut into plain and matched parts for highlighting: `[["Milk ", false], ["Dili", true]]`.
 * Matching is case-insensitive on the original text; overlapping matches merge.
 */
export function highlight(text: string, query: string): [string, boolean][] {
  const lower = text.toLocaleLowerCase("hy");
  const marks = new Array<boolean>(text.length).fill(false);
  for (const w of query.toLocaleLowerCase("hy").split(/[\s«»“”"']+/u).filter((x) => x.length > 1)) {
    for (let i = lower.indexOf(w); i !== -1; i = lower.indexOf(w, i + 1)) marks.fill(true, i, i + w.length);
  }
  const parts: [string, boolean][] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts.at(-1);
    if (last && last[1] === marks[i]) last[0] += text[i];
    else parts.push([text[i]!, marks[i]!]);
  }
  return parts;
}

/** The query as URL parameters (defaults left out) and back. */
export function toParams(query: Query, lang: string): URLSearchParams {
  const p = new URLSearchParams();
  if (query.q) p.set("q", query.q);
  if (query.kind) p.set("kind", query.kind);
  if (query.seller) p.set("seller", query.seller);
  if (query.sort !== "unit") p.set("sort", query.sort);
  if (lang === "en") p.set("lang", "en");
  return p;
}

export function fromParams(p: URLSearchParams): Query {
  const kind = p.get("kind"), sort = p.get("sort");
  return {
    q: p.get("q") ?? "",
    kind: kind === "importer" || kind === "producer" || kind === "supermarket" ? kind : "",
    seller: p.get("seller") ?? "",
    sort: sort === "price" || sort === "name" ? sort : "unit",
  };
}

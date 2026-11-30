/**
 * The supplier registry (`web/data/suppliers.json`): Armenian importers and producers of everyday
 * supermarket goods, with contacts taken from their own sites.
 *
 * Pure helpers (validation, robots.txt rules, page signals, brand leads) live here so they can be
 * tested; `supplier_cli.ts` wires them to the network and the files.
 */
import { normalize } from "../web/src/search.ts";

/** Supermarket aisles used to tag what a supplier sells; `gaps` counts suppliers per aisle. */
export const AISLES = ["dairy", "meat", "fish", "produce", "bakery", "grocery", "sweets", "snacks", "frozen", "drinks",
  "coffee-tea", "alcohol", "baby", "household", "hygiene", "homeware", "pet"] as const;
export type Aisle = (typeof AISLES)[number];
export const KINDS = ["importer", "producer"] as const;

export interface Retail {
  /** Sells to private buyers (own shop, online store or factory outlet). */
  public: boolean;
  /** Where a private buyer orders or finds the shops. */
  shop?: string;
  /** Minimum order, delivery terms and similar, as the seller states them. */
  note?: { en: string; hy: string };
}
export interface Supplier {
  name: { en: string; hy: string };
  kind: (typeof KINDS)[number];
  sells: { en: string; hy: string };
  aisles?: Aisle[];
  brands?: string[];
  site: string;
  contact: string | null;
  phones: string[];
  emails: string[];
  retail?: Retail;
  /** Armenian taxpayer number (ՀՎՀՀ, 8 digits) as the official registers give it; joins entries with register rows. */
  taxId?: string;
  /** Date (YYYY-MM-DD) the entry was last checked on the supplier's own site. */
  checked?: string;
}
export interface Registry { checked: string; suppliers: Supplier[] }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isUrl = (v: unknown): boolean => {
  if (typeof v !== "string") return false;
  try {
    return ["http:", "https:"].includes(new URL(v).protocol);
  } catch {
    return false;
  }
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const PHONE = /^\+?[\d ()-]{4,20}$/u;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;

/** Host without a leading `www.`, lower case; `""` for a value that is not a URL. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./u, "");
  } catch {
    return "";
  }
}

function bilingualProblems(v: unknown, field: string): string[] {
  return isObj(v) && isText(v.en) && isText(v.hy) ? [] : [`${field} needs non-empty en and hy`];
}

function retailProblems(v: unknown): string[] {
  if (v === undefined) return [];
  if (!isObj(v) || typeof v.public !== "boolean") return ["retail.public must be true or false"];
  const out: string[] = [];
  if (v.shop !== undefined && !isUrl(v.shop)) out.push("retail.shop must be a URL");
  if (v.note !== undefined) out.push(...bilingualProblems(v.note, "retail.note"));
  return out;
}

/**
 * Problems with one registry entry (empty when it is valid).
 *
 * @example supplierProblems({ name: { en: "X", hy: "Ք" }, kind: "shop" }) // ["kind must be importer or producer", ...]
 */
export function supplierProblems(s: unknown): string[] {
  if (!isObj(s)) return ["entry must be an object"];
  const out = [...bilingualProblems(s.name, "name"), ...bilingualProblems(s.sells, "sells")];
  if (!KINDS.includes(s.kind as Supplier["kind"])) out.push("kind must be importer or producer");
  if (!isUrl(s.site)) out.push("site must be an http(s) URL");
  if (s.contact !== null && !isUrl(s.contact)) out.push("contact must be a URL or null");
  if (!Array.isArray(s.phones) || !s.phones.every((p) => typeof p === "string" && PHONE.test(p))) out.push("phones must be phone numbers");
  if (!Array.isArray(s.emails) || !s.emails.every((m) => typeof m === "string" && EMAIL.test(m))) out.push("emails must be addresses");
  if (s.aisles !== undefined && (!Array.isArray(s.aisles) || !s.aisles.length || !s.aisles.every((a) => AISLES.includes(a as Aisle)))) {
    out.push(`aisles must be a non-empty list from: ${AISLES.join(", ")}`);
  }
  if (s.brands !== undefined && (!Array.isArray(s.brands) || !s.brands.every(isText))) out.push("brands must be non-empty texts");
  if (s.taxId !== undefined && !(typeof s.taxId === "string" && /^\d{8}$/u.test(s.taxId))) out.push("taxId must be 8 digits");
  if (s.checked !== undefined && !(typeof s.checked === "string" && DATE.test(s.checked))) out.push("checked must be YYYY-MM-DD");
  return [...out, ...retailProblems(s.retail)];
}

/**
 * Problems with the whole registry: invalid entries (prefixed with their index and name) and
 * suppliers listed twice (same site host or same English name).
 */
export function registryProblems(reg: unknown): string[] {
  if (!isObj(reg) || !(typeof reg.checked === "string" && DATE.test(reg.checked)) || !Array.isArray(reg.suppliers)) {
    return ["registry needs checked (YYYY-MM-DD) and a suppliers list"];
  }
  const out: string[] = [];
  const seen = new Map<string, number>();
  reg.suppliers.forEach((s: unknown, i) => {
    const label = `#${i} ${isObj(s) && isObj(s.name) ? String(s.name.en) : "?"}`;
    out.push(...supplierProblems(s).map((p) => `${label}: ${p}`));
    if (!isObj(s)) return;
    const keys = [`host ${hostOf(String(s.site))}`, `name ${isObj(s.name) ? normalize(String(s.name.en)).trim() : ""}`];
    for (const key of keys) {
      const first = seen.get(key);
      if (first !== undefined) out.push(`${label}: same ${key} as #${first}`);
      else seen.set(key, i);
    }
  });
  return out;
}

/** The registry entry with the same site host as `url`, if any. */
export function findByHost(reg: Registry, url: string): Supplier | undefined {
  const host = hostOf(url);
  return host ? reg.suppliers.find((s) => hostOf(s.site) === host) : undefined;
}

/** Number of suppliers per aisle (every aisle listed) and the names of untagged suppliers. */
export function aisleGaps(reg: Registry): { aisles: Record<Aisle, { suppliers: number; public: number }>; untagged: string[] } {
  const aisles = Object.fromEntries(AISLES.map((a) => [a, { suppliers: 0, public: 0 }])) as Record<Aisle, { suppliers: number; public: number }>;
  const untagged: string[] = [];
  for (const s of reg.suppliers) {
    if (!s.aisles?.length) untagged.push(s.name.en);
    for (const a of s.aisles ?? []) {
      aisles[a].suppliers++;
      if (s.retail?.public) aisles[a].public++;
    }
  }
  return { aisles, untagged };
}

function compileRule(path: string): RegExp {
  const anchored = path.endsWith("$");
  const body = (anchored ? path.slice(0, -1) : path).replace(/[.+?^{}()|[\]\\]/gu, "\\$&").replaceAll("*", ".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`, "u");
}

/**
 * Whether robots.txt lets `agent` fetch `path`: the groups naming the agent (or `*` when none do),
 * longest matching rule wins, `Allow` wins a tie, `*` and `$` supported.
 *
 * @example robotsAllows("User-agent: *\nDisallow: /catalog/", "colombo-am-research", "/catalog/x") // false
 */
export function robotsAllows(txt: string, agent: string, path: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let open = false;
  for (const raw of txt.split(/\r?\n/u)) {
    const m = /^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*$/u.exec(raw.replace(/#.*/u, ""));
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!;
    if (key === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else if ((key === "allow" || key === "disallow") && groups.length) {
      open = false;
      if (value) groups.at(-1)!.rules.push({ allow: key === "allow", path: value });
    }
  }
  const me = agent.toLowerCase();
  const named = groups.filter((g) => g.agents.some((a) => a !== "*" && me.includes(a)));
  const rules = (named.length ? named : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  let best: { allow: boolean; path: string } | undefined;
  for (const r of rules) {
    if (!compileRule(r.path).test(path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best?.allow ?? true;
}

/** Agents whose robots.txt rules all apply to this project: its own user agent and the crawler Claude runs as. */
export const AGENTS = ["colombo-am-research", "ClaudeBot"];

/**
 * Whether robots.txt lets every one of `AGENTS` fetch `path`; a site that shuts out ClaudeBot is not
 * used even though the project sends its own user agent.
 *
 * @example allowedForUs("User-agent: ClaudeBot\nDisallow: /", "/") // false
 */
export const allowedForUs = (txt: string, path: string): boolean => AGENTS.every((a) => robotsAllows(txt, a, path));

/** Sitemap URLs that robots.txt names. */
export const robotsSitemaps = (txt: string): string[] => [...txt.matchAll(/^\s*sitemap\s*:\s*(\S+)/gimu)].map((m) => m[1]!);

export interface PageSignals {
  phones: string[];
  emails: string[];
  /** Links that look like contact, about or "where to buy" pages. */
  contactLinks: string[];
  /** Links that look like an online shop (cart, checkout, shop, order). */
  shopLinks: string[];
  /** Number of price-looking amounts (֏, դր., AMD). */
  prices: number;
}

const CONTACT_LINK = /contact|kontakt|about|where-to-buy|stores|shops|partners|կապ|контакт/iu;
/** `decodeURIComponent`, or the text unchanged when it holds a malformed escape (e.g. `50%`). */
function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

const ASSET = /\.(css|js|png|jpe?g|webp|svg|gif|ico|woff2?|pdf)$/iu;
const SHOP_LINK = /cart|basket|checkout|\/shop\b|\/store\b|order|զամբյուղ|корзин/iu;

/**
 * Contacts and shop hints found in a page's HTML; links are absolute and listed once.
 *
 * @example pageSignals('<a href="tel:+37410123456">x</a>', "https://x.am/").phones // ["+37410123456"]
 */
export function pageSignals(html: string, base: string): PageSignals {
  const hrefs = [...html.matchAll(/href\s*=\s*["']([^"'#]+)["']/giu)].map((m) => m[1]!.trim());
  const phones = new Set<string>();
  const emails = new Set<string>();
  const contactLinks = new Set<string>();
  const shopLinks = new Set<string>();
  for (const href of hrefs) {
    if (/^tel:/iu.test(href)) phones.add(decode(href.slice(4)).replace(/[^\d+]/gu, ""));
    else if (/^mailto:/iu.test(href)) emails.add(decode(href.slice(7)).split("?")[0]!.toLowerCase());
    else {
      let abs: string;
      try {
        abs = new URL(href, base).href;
      } catch {
        continue;
      }
      if (hostOf(abs) !== hostOf(base) || ASSET.test(new URL(abs).pathname)) continue;
      if (CONTACT_LINK.test(decode(abs))) contactLinks.add(abs);
      else if (SHOP_LINK.test(abs)) shopLinks.add(abs);
    }
  }
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/giu, " ").replace(/<[^>]+>/gu, " ");
  for (const m of text.matchAll(/\(?\+374\)?[\s-]?\(?\d{2}\)?[\s-]?\d{2,3}[\s-]?\d{2,3}[\s-]?\d{0,3}/gu)) phones.add(m[0].replace(/[^\d+]/gu, ""));
  for (const m of text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu)) if (!/\.(png|jpe?g|webp|svg|gif)$/iu.test(m[0])) emails.add(m[0].toLowerCase());
  const prices = [...text.matchAll(/\d[\d\s.,]*\s?(?:֏|դր\.?|AMD)/gu)].length;
  return { phones: [...phones].filter((p) => p.replace("+", "").length >= 8), emails: [...emails], contactLinks: [...contactLinks], shopLinks: [...shopLinks].slice(0, 20), prices };
}

export interface Lead { brand: string; products: number; categories: string[]; known: boolean }
interface NamedProduct { name: string; category: string | null }

/** Normalized names and brands a supplier is known by, for matching brand leads. */
function knownNames(reg: Registry): Set<string> {
  const out = new Set<string>();
  for (const s of reg.suppliers) for (const n of [s.name.en, s.name.hy, ...(s.brands ?? [])]) out.add(normalize(n).replace(/\s+/gu, " ").trim());
  return out;
}

/**
 * Brands quoted in supermarket product names («Name» or "Name"), most products first, with their
 * three commonest categories. `known` marks brands that match a registry name or brand. Quoted words
 * are mostly brands but not always (e.g. «Խաշ»), so treat the list as leads to check.
 *
 * @example brandLeads([{ name: "Կաթ «Մարիաննա» 1լ", category: "Milk" }], reg, 1)[0] // { brand: "Մարիաննա", products: 1, ... }
 */
export function brandLeads(products: NamedProduct[], reg: Registry, min = 10): Lead[] {
  const byBrand = new Map<string, { brand: string; products: number; categories: Map<string, number> }>();
  for (const p of products) {
    for (const m of p.name.matchAll(/[«"“]([^«»"“”]{2,30})[»"”]/gu)) {
      const brand = m[1]!.trim();
      const key = normalize(brand).replace(/\s+/gu, " ").trim();
      if (!key || /^\d/u.test(key)) continue;
      const b = byBrand.get(key) ?? { brand, products: 0, categories: new Map() };
      b.products++;
      if (p.category) b.categories.set(p.category, (b.categories.get(p.category) ?? 0) + 1);
      byBrand.set(key, b);
    }
  }
  const known = knownNames(reg);
  return [...byBrand.entries()]
    .filter(([, b]) => b.products >= min)
    .map(([key, b]) => ({
      brand: b.brand,
      products: b.products,
      categories: [...b.categories.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([c]) => c),
      known: known.has(key),
    }))
    .sort((a, b) => b.products - a.products || a.brand.localeCompare(b.brand, "hy"));
}

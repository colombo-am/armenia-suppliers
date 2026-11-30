/** Supplier directory logic: aisles, matching and URL state. No DOM, so it runs (and is tested) under Node too. */
import { normalize, words } from "./search.ts";

export type Kind = "importer" | "producer";
export interface Supplier {
  name: { en: string; hy: string };
  kind: Kind;
  sells: { en: string; hy: string };
  aisles?: string[];
  brands?: string[];
  site: string;
  contact: string | null;
  phones: string[];
  emails: string[];
  retail?: { public: boolean; shop?: string; note?: { en: string; hy: string } };
  checked?: string;
}
export interface Data { checked: string; suppliers: Supplier[] }

export interface Aisle {
  key: string;
  icon: string;
  en: string;
  hy: string;
  /** Everyday words (en, hy, ru) a shopper might type for goods in this aisle. */
  words: string;
}

/** Same keys as `AISLES` in scraper/suppliers.ts, in supermarket walking order. */
export const AISLES: Aisle[] = [
  { key: "dairy", icon: "🥛", en: "Dairy", hy: "Կաթնամթերք", words: "milk cheese butter yogurt matsun sour cream կաթ պանիր կարագ մածուն թթվասեր թան молоко сыр" },
  { key: "meat", icon: "🥩", en: "Meat", hy: "Միս", words: "meat sausage ham chicken beef pork միս երշիկ նրբերշիկ հավ տավար խոզ мясо колбаса" },
  { key: "fish", icon: "🐟", en: "Fish", hy: "Ձուկ", words: "fish seafood salmon trout shrimp ձուկ իշխան սաղմոն ծովամթերք рыба" },
  { key: "produce", icon: "🍎", en: "Fruit & veg", hy: "Մրգեր և բանջարեղեն", words: "fruit vegetables dried fruit greens honey միրգ բանջարեղեն չիր կանաչի մեղր фрукты овощи" },
  { key: "bakery", icon: "🍞", en: "Bread & bakery", hy: "Հաց և խմորեղեն", words: "bread lavash gata cake buns pastry հաց լավաշ գաթա տորթ խմորեղեն хлеб" },
  { key: "grocery", icon: "🌾", en: "Grocery", hy: "Նպարեղեն", words: "flour pasta rice buckwheat oil spices sugar salt canned sauce ալյուր մակարոն բրինձ հնդկաձավար ձեթ համեմունք շաքար աղ պահածո սոուս мука макароны" },
  { key: "sweets", icon: "🍫", en: "Sweets", hy: "Քաղցրավենիք", words: "chocolate candy sweets cookies biscuits wafers շոկոլադ կոնֆետ թխվածքաբլիթ վաֆլի քաղցրավենիք конфеты шоколад" },
  { key: "snacks", icon: "🥨", en: "Snacks & nuts", hy: "Աղանդեր և ընկույզ", words: "chips crackers nuts seeds popcorn չիպս կրեկեր ընկույզ սերմ ադիբուդի чипсы орехи" },
  { key: "frozen", icon: "🧊", en: "Frozen", hy: "Սառեցված", words: "frozen ice cream dumplings pelmeni սառեցված պաղպաղակ պելմեն խինկալի мороженое пельмени" },
  { key: "drinks", icon: "🧃", en: "Water & drinks", hy: "Ջուր և ըմպելիք", words: "water mineral juice soda lemonade ջուր հանքային հյութ լիմոնադ вода сок" },
  { key: "coffee-tea", icon: "☕", en: "Coffee & tea", hy: "Սուրճ և թեյ", words: "coffee tea սուրճ թեյ кофе чай" },
  { key: "alcohol", icon: "🍷", en: "Wine & spirits", hy: "Գինի և խմիչք", words: "wine brandy cognac beer vodka spirits գինի կոնյակ գարեջուր օղի вино коньяк пиво" },
  { key: "baby", icon: "🍼", en: "Baby", hy: "Մանկական", words: "baby diapers nappies formula baby food մանկական տակդիր մանկական սնունդ подгузники детское" },
  { key: "household", icon: "🧽", en: "Cleaning", hy: "Մաքրություն", words: "detergent washing powder dish soap cleaning bleach paper towels լվացքի փոշի սպասք լվանալու մաքրող անձեռոցիկ бытовая химия порошок" },
  { key: "hygiene", icon: "🧴", en: "Personal care", hy: "Անձնական հիգիենա", words: "shampoo soap toothpaste deodorant cosmetics pads razor շամպուն օճառ ատամի մածուկ դեզոդորանտ կոսմետիկա шампунь мыло" },
  { key: "homeware", icon: "🍽️", en: "Home & kitchen", hy: "Տուն և խոհանոց", words: "kitchenware dishes pans containers bags foil packaging սպասք կաթսա տարա տոպրակ փաթեթավորում посуда" },
  { key: "pet", icon: "🐾", en: "Pets", hy: "Կենդանիներ", words: "pet cat dog food litter կատու շուն կեր կենդանի корм кошка собака" },
];
const BY_KEY = new Map(AISLES.map((a) => [a.key, a]));
export const aisleOf = (key: string): Aisle | undefined => BY_KEY.get(key);

export interface Query { q: string; aisle: string; kind: Kind | ""; pub: boolean }
export const EMPTY: Query = { q: "", aisle: "", kind: "", pub: false };

/** Normalised text (words separated by single spaces, with a leading one) a query is matched against: names, what it sells, brands and its aisles' everyday words. */
export function haystack(s: Supplier): string {
  const aisleText = (s.aisles ?? []).flatMap((k) => { const a = BY_KEY.get(k); return a ? [a.en, a.hy, a.words] : []; });
  return ` ${normalize([s.name.en, s.name.hy, s.sells.en, s.sells.hy, ...(s.brands ?? []), ...aisleText].join(" ")).replace(/\s+/gu, " ")}`;
}

/** Whether every word of `q` begins a word of `text` (from `haystack`), so "ham" finds ham but not shampoo. */
export const matchesText = (text: string, q: string): boolean => words(q).every((w) => text.includes(` ${w}`));

/** Whether a supplier passes every part of the query except, when `skip` names it, that part (for facet counts). */
export function matches(s: Supplier, text: string, q: Query, skip?: "aisle" | "kind" | "pub"): boolean {
  return matchesText(text, q.q)
    && (skip === "aisle" || !q.aisle || (s.aisles ?? []).includes(q.aisle))
    && (skip === "kind" || !q.kind || s.kind === q.kind)
    && (skip === "pub" || !q.pub || s.retail?.public === true);
}

export interface Indexed { s: Supplier; text: string }
export const index = (data: Data): Indexed[] => data.suppliers.map((s) => ({ s, text: haystack(s) }));

/**
 * Matching suppliers, households' sellers first, then by name in the page language.
 *
 * @example filter(index(data), { ...EMPTY, q: "cheese" }, "en") // dairy suppliers
 */
export function filter(items: Indexed[], q: Query, lang: "en" | "hy"): Supplier[] {
  return items.filter((i) => matches(i.s, i.text, q)).map((i) => i.s)
    .sort((a, b) => Number(b.retail?.public === true) - Number(a.retail?.public === true) || a.name[lang].localeCompare(b.name[lang], lang));
}

/** Counts per aisle, per kind and of households' sellers, each ignoring its own filter. */
export function facets(items: Indexed[], q: Query): { aisles: Record<string, number>; kinds: Record<Kind, number>; pub: number } {
  const aisles: Record<string, number> = {};
  const kinds: Record<Kind, number> = { importer: 0, producer: 0 };
  let pub = 0;
  for (const { s, text } of items) {
    if (matches(s, text, q, "aisle")) for (const a of s.aisles ?? []) aisles[a] = (aisles[a] ?? 0) + 1;
    if (matches(s, text, q, "kind")) kinds[s.kind]++;
    if (matches(s, text, q, "pub") && s.retail?.public) pub++;
  }
  return { aisles, kinds, pub };
}

/** Query from URL parameters, ignoring unknown values. */
export function fromParams(p: URLSearchParams): Query {
  const kind = p.get("kind");
  const aisle = p.get("aisle") ?? "";
  return { q: p.get("q") ?? "", aisle: BY_KEY.has(aisle) ? aisle : "", kind: kind === "importer" || kind === "producer" ? kind : "", pub: p.get("home") === "1" };
}

/** URL parameters for a query and language, leaving out defaults. */
export function toParams(q: Query, lang: "en" | "hy"): URLSearchParams {
  const p = new URLSearchParams();
  if (q.q.trim()) p.set("q", q.q.trim());
  if (q.aisle) p.set("aisle", q.aisle);
  if (q.kind) p.set("kind", q.kind);
  if (q.pub) p.set("home", "1");
  if (lang === "en") p.set("lang", "en");
  return p;
}

/** `tel:` link for a phone as written on the supplier's site; short numbers (e.g. 8014) stay as they are. */
export const telHref = (phone: string): string => `tel:${phone.replace(/[^\d+]/gu, "")}`;

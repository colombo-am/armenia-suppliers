/**
 * Armenia's official food-operator registers (Food Safety Inspection Body, snund.gov.am/ռեեստր), published
 * as Google Sheets: the EAEU register of controlled-goods operators and the register of production sites
 * whose food needs state registration. Both list animal-origin food only (dairy, meat, fish, eggs, honey).
 */
import type { Aisle, Supplier } from "./suppliers.ts";
import { matchScore } from "./translit.ts";

/** One company from the registers, before anyone has looked for its website. */
export interface Lead {
  taxId: string;
  /** Name as the register writes it (Russian, with legal form). */
  name: string;
  address: string;
  products: string[];
  activity: string;
  aisles: Aisle[];
  kind: "producer" | "importer";
}

/**
 * Rows of RFC 4180 CSV (quoted fields may hold commas, quotes as "" and newlines).
 *
 * @example parseCsv('a,"b,""c"""\n') // [["a", 'b,"c"']]
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const clean = (s: string | undefined): string => (s ?? "").replace(/\s+/gu, " ").trim();
const digits = (s: string): string => s.replace(/\D/gu, "");

const AISLE_WORDS: [Aisle, RegExp][] = [
  ["dairy", /молок|молоч|сыр|сливоч|яйц|яиц/iu],
  ["meat", /мяс|свинин|говядин|баранин|птиц|колбас|сало/iu],
  ["fish", /рыб|икр|рак|форел|осетр|морепродукт/iu],
  ["produce", /мед[а ,)]|меда|мёд|пчел/iu],
];
/** Rows a household cannot buy from: removed from the register, feed, wool, fur, live animals only. */
const OUT_STATUS = /исключ/iu;
const NOT_FOOD = /^(?:[^,]*(?:корм|шерст|пушн|норк))[^]*$/iu;

/** Supermarket aisles a register's product text names. */
export const aislesOf = (products: string): Aisle[] => AISLE_WORDS.filter(([, re]) => re.test(products)).map(([a]) => a);

/** An operator that only stores, carries and sells is an importer or wholesaler, not a producer. */
export const kindOf = (activity: string): Lead["kind"] => (/произв|перераб|убой/iu.test(activity) ? "producer" : "importer");

function lead(taxId: string, name: string, address: string, products: string, activity: string, status: string): Lead | null {
  if (taxId.length !== 8 || !name || OUT_STATUS.test(status) || NOT_FOOD.test(products)) return null;
  const aisles = aislesOf(products);
  if (!aisles.length) return null;
  return { taxId, name, address, products: [products], activity, aisles, kind: kindOf(activity) };
}

/** Leads from the EAEU register CSV (header row starts with «Вид продукции», then a row of column codes). */
export function eaeuLeads(rows: string[][]): Lead[] {
  const head = rows.findIndex((r) => clean(r[0]).startsWith("Вид продукции"));
  if (head < 0) throw new Error("EAEU register: header row not found");
  return rows.slice(head + 2).flatMap((r) => lead(digits(r[3] ?? ""), clean(r[4]), clean(`${clean(r[5])}, ${clean(r[6])}`), clean(r[0]), clean(r[7]), clean(r[8])) ?? []);
}

/** Leads from the state-registration register CSV (ids like «AM 0940-4465»; product text after « - » in the activity column). */
export function stateRegLeads(rows: string[][]): Lead[] {
  const head = rows.findIndex((r) => clean(r[0]).startsWith("Идентификационный"));
  if (head < 0) throw new Error("state-registration register: header row not found");
  return rows.slice(head + 1).flatMap((r) => {
    const [activity = "", products = activity] = clean(r[4]).split(" - ");
    return lead(digits(r[0] ?? "").slice(-8), clean(r[1]), clean(r[3]) || clean(r[2]), products, activity, clean(r[8])) ?? [];
  });
}

/** One lead per taxpayer: products, aisles and activities of all its rows; producer if any row produces. */
export function mergeLeads(leads: Lead[]): Lead[] {
  const by = new Map<string, Lead>();
  for (const l of leads) {
    const had = by.get(l.taxId);
    if (!had) { by.set(l.taxId, { ...l, products: [...l.products], aisles: [...l.aisles] }); continue; }
    for (const p of l.products) if (!had.products.includes(p)) had.products.push(p);
    for (const a of l.aisles) if (!had.aisles.includes(a)) had.aisles.push(a);
    if (l.kind === "producer") had.kind = "producer";
    if (!had.activity.includes(l.activity)) had.activity = clean(`${had.activity}; ${l.activity}`);
  }
  return [...by.values()];
}

/** Leads not yet in the registry, by taxpayer number or by a full name match with an entry's English or Armenian name. */
export function newLeads(leads: Lead[], suppliers: Supplier[]): Lead[] {
  const ids = new Set(suppliers.flatMap((s) => s.taxId ?? []));
  return leads.filter((l) => !ids.has(l.taxId) && !suppliers.some((s) => matchScore(l.name, s.name.en) === 1 || matchScore(l.name, s.name.hy) === 1));
}

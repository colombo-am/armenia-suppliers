/**
 * Tools for growing the supplier registry (`web/data/suppliers.json`); the `sup-find` skill calls them.
 *
 * CLI (JSON on stdout; exit code 1 when something is wrong):
 *     node scraper/supplier_cli.ts validate                 # schema and duplicate check
 *     node scraper/supplier_cli.ts gaps                     # suppliers per aisle, untagged entries
 *     node scraper/supplier_cli.ts leads [min] [category]   # supermarket brands with no supplier yet
 *     node scraper/supplier_cli.ts check <url>              # robots.txt, contacts and shop hints of a site
 *     node scraper/supplier_cli.ts add <entry.json>         # validate one entry (or a list) and append it
 *
 * `check` makes at most two polite requests (robots.txt, then the page) with the project's
 * user agent and never fetches a page robots.txt disallows.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as fetch from "./fetch.ts";
import * as S from "./suppliers.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const REGISTRY = `${ROOT}web/data/suppliers.json`;
const PRODUCTS = `${ROOT}data/products.json`;
const AGENT = "colombo-am-research";

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const print = (v: unknown) => console.log(JSON.stringify(v, null, 1));

function validate(): number {
  const problems = S.registryProblems(readJson<unknown>(REGISTRY));
  print({ ok: !problems.length, problems });
  return problems.length ? 1 : 0;
}

function gaps(): number {
  print(S.aisleGaps(readJson<S.Registry>(REGISTRY)));
  return 0;
}

/** Products of the supermarket sources, which carry the widest brand range. */
function supermarketProducts(): { name: string; category: string | null }[] {
  const data = readJson<Record<string, { products?: { name: string; category: string | null }[] }>>(PRODUCTS);
  return ["yerevancity", "sas"].flatMap((k) => data[k]?.products ?? []);
}

function leads(min: string | undefined, category: string | undefined): number {
  const n = min === undefined ? 10 : Number(min);
  if (!Number.isInteger(n) || n < 1) throw new Error(`min must be a positive integer, got ${min}`);
  const want = category?.toLowerCase();
  const products = supermarketProducts().filter((p) => !want || (p.category ?? "").toLowerCase().includes(want));
  print(S.brandLeads(products, readJson<S.Registry>(REGISTRY), n).filter((l) => !l.known));
  return 0;
}

/** robots.txt text, `""` when the site has none (404), `null` when it could not be read. */
async function robots(origin: string): Promise<string | null> {
  try {
    return await fetch.request(`${origin}/robots.txt`, { timeout: 20 });
  } catch (e) {
    if (e instanceof fetch.HTTPError && e.status === 404) return "";
    return null;
  }
}

async function check(url: string | undefined): Promise<number> {
  if (!url || !S.hostOf(url)) throw new Error("usage: check <http(s) url>");
  const page = new URL(url);
  const known = S.findByHost(readJson<S.Registry>(REGISTRY), url);
  const txt = await robots(page.origin);
  const report: Record<string, unknown> = { url, inRegistry: known?.name.en ?? null, robots: txt === null ? "unreadable" : txt ? "present" : "none" };
  if (txt === null || !S.robotsAllows(txt, AGENT, page.pathname + page.search)) {
    print({ ...report, allowed: txt === null ? "unknown" : false, note: "not fetched: robots.txt disallows it or could not be read" });
    return txt === null ? 1 : 0;
  }
  report.allowed = true;
  report.sitemaps = S.robotsSitemaps(txt);
  try {
    print({ ...report, ...S.pageSignals(await fetch.request(url, { timeout: 20 }), url) });
    return 0;
  } catch (e) {
    print({ ...report, error: String(e) });
    return 1;
  }
}

/** Append one entry or a list of entries, refusing the whole batch if any entry or the result is invalid. */
function add(path: string | undefined): number {
  if (!path) throw new Error("usage: add <entry.json>");
  const input = readJson<unknown>(path);
  const entries = Array.isArray(input) ? input : [input];
  const reg = readJson<S.Registry>(REGISTRY);
  const today = new Date().toISOString().slice(0, 10);
  const stamp = (e: unknown) => (typeof e === "object" && e !== null && !("checked" in e) ? { ...e, checked: today } : e);
  const next = { ...reg, suppliers: [...reg.suppliers, ...entries.map(stamp)] as S.Supplier[] };
  const problems = S.registryProblems(next);
  if (problems.length) {
    print({ ok: false, added: 0, problems });
    return 1;
  }
  fetch.writeJson(REGISTRY, next, 1);
  print({ ok: true, added: entries.length, total: next.suppliers.length });
  return 0;
}

async function main(argv: string[]): Promise<number> {
  const [cmd, a, b] = argv;
  switch (cmd) {
    case "validate": return validate();
    case "gaps": return gaps();
    case "leads": return leads(a, b);
    case "check": return check(a);
    case "add": return add(a);
    default:
      console.error("usage: node scraper/supplier_cli.ts validate | gaps | leads [min] [category] | check <url> | add <entry.json>");
      return 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    return 2;
  });
}

/**
 * Armenia's state register of legal entities (e-register.moj.am, robots.txt allows all): a company's
 * official Armenian name, address and whether it is being wound up, looked up by taxpayer number (ՀՎՀՀ).
 * karg.am mirrors this register but shuts out ClaudeBot, so this is the source to use.
 */
import { request } from "./fetch.ts";

const BASE = "https://e-register.moj.am";

export interface Company {
  taxId: string;
  /** Official name with legal form, e.g. «ԴԻԼԻ» ՍՊԸ. */
  name: string;
  address: string;
  /** False when the register records liquidation or that the company has stopped. */
  active: boolean;
  url: string;
}

const text = (html: string): string => html.replace(/<[^>]+>/gu, " ").replace(/&nbsp;/gu, " ").replace(/&quot;/gu, '"').replace(/&amp;/gu, "&").replace(/\s+/gu, " ").trim();

/** Company page paths and names in a search result page. */
export function searchHits(html: string): { path: string; name: string }[] {
  return [...html.matchAll(/<article[^>]*company-search-result[^>]*>\s*<a href="(\/hy\/companies\/\d+)">\s*<h4>([\s\S]*?)<\/h4>/gu)]
    .map((m) => ({ path: m[1]!, name: text(m[2]!) }));
}

/** Details from a company page, or null when it is not the company with `taxId`. */
export function companyPage(html: string, taxId: string, url: string): Company | null {
  const page = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gu, "").replace(/<[^>]+>/gu, " | ")
    .replace(/&nbsp;/gu, " ").replace(/&quot;/gu, '"').replace(/&amp;/gu, "&").replace(/\s+/gu, " ").replace(/(\|\s*)+/gu, "| ");
  if (!page.includes(`ՀՎՀՀ | ${taxId} `)) return null;
  const status = /Կարգավիճակ \| ([^|]+)/u.exec(page)?.[1] ?? "";
  return {
    taxId,
    name: /Ընկերության որոնում \| ([^|]+) \| Կարգավիճակ/u.exec(page)?.[1]?.trim() ?? "",
    address: /Գտնվելու վայր \| ([^|]+)/u.exec(page)?.[1]?.trim() ?? "",
    active: /գրառված չեն/u.test(status),
    url,
  };
}

/**
 * The register's entry for a taxpayer number: one search, then the company page (two requests).
 * Null when the number finds no company or the page is for another one.
 *
 * @example await lookup("07904563") // { name: "«ԴԻԼԻ» ՍՊԸ", active: true, … }
 */
export async function lookup(taxId: string): Promise<Company | null> {
  if (!/^\d{8}$/u.test(taxId)) throw new Error(`taxpayer number must be 8 digits: ${taxId}`);
  const hits = searchHits(await request(`${BASE}/hy/search/companies?query=${taxId}`));
  if (hits.length !== 1) return null;
  const url = `${BASE}${hits[0]!.path}`;
  return companyPage(await request(url), taxId, url);
}

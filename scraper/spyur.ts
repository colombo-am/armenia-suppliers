/**
 * Spyur (spyur.am) company and category pages. robots.txt allows both (Crawl-delay 10; paginated
 * listings and search are disallowed). A company page's own phones and links are kept as leads only:
 * registry contacts still come from the company's own site.
 */

export interface SpyurCompany {
  name: string;
  sites: string[];
  socials: string[];
  phones: string[];
  address: string;
  categories: { id: string; name: string }[];
}
export interface SpyurCategory {
  name: string;
  companies: { id: string; slug: string; name: string }[];
}

const text = (html: string): string =>
  html.replace(/<br\s*\/?>/giu, ", ").replace(/<[^>]+>/gu, " ").replace(/&quot;/gu, '"').replace(/&amp;/gu, "&").replace(/&#0?39;/gu, "'")
    .replace(/&nbsp;/gu, " ").replace(/\s+/gu, " ").replace(/\s+,/gu, ",").trim();
const uniq = <T>(xs: T[]): T[] => [...new Set(xs)];
const SOCIAL = /facebook|instagram|youtube|t\.me|linkedin|tiktok|twitter|x\.com|ok\.ru|vk\.com/iu;

/** Details from a company page (`/en/companies/<slug>/<id>/`). */
export function companyPage(html: string): SpyurCompany {
  const links = [...html.matchAll(/<a class="web_link( [a-z_]+)?" href="([^"]+)"/gu)].map((m) => ({ cls: m[1] ?? "", href: m[2]! }));
  const own = links.filter((l) => !/spyur/iu.test(l.href + l.cls));
  return {
    name: text(/<h1[^>]*>([\s\S]*?)<\/h1>/u.exec(html)?.[1] ?? ""),
    sites: uniq(own.filter((l) => !l.cls && !SOCIAL.test(l.href)).map((l) => l.href)),
    socials: uniq(own.filter((l) => l.cls || SOCIAL.test(l.href)).map((l) => l.href)),
    phones: uniq([...html.matchAll(/<a href="tel:([^"]+)" class="call">/gu)].map((m) => m[1]!)),
    address: text(/<div class="address_block">([\s\S]*?)<\/div>/u.exec(html)?.[1] ?? ""),
    categories: uniq([...html.matchAll(/<a href="\/en\/business_directory\/bd\/(\d+)\/?">([^<]+)<\/a>/gu)].map((m) => `${m[1]}\t${text(m[2]!)}`))
      .map((s) => { const [id, name] = s.split("\t"); return { id: id!, name: name! }; }),
  };
}

/** Name and listed companies of a category page (`/en/business_directory/bd/<id>/`). */
export function categoryPage(html: string): SpyurCategory {
  return {
    name: text(/<h1 class="page_title"[^>]*>([\s\S]*?)<\/h1>/u.exec(html)?.[1] ?? ""),
    companies: [...html.matchAll(/<a href="\/en\/companies\/([^/"]+)\/(\d+)"[\s\S]*?<span class="company_name[^"]*">([\s\S]*?)<\/span>/gu)]
      .map((m) => ({ id: m[2]!, slug: m[1]!, name: text(m[3]!) })),
  };
}

const CATEGORY_AISLES: [string, RegExp][] = [
  ["dairy", /\b(?:milk|dairy|cheese|butter|yogh?urt|matsun|kefir|sour cream|cottage)/iu],
  ["meat", /\b(?:meat|sausage|ham|bacon|poultry|chicken|beef|pork|lamb|basturma|sujukh|frankfurter)/iu],
  ["fish", /\b(?:fish|trout|caviar|seafood|sturgeon|shrimp)/iu],
  ["produce", /\b(?:fruit|vegetable|greens|potato|dried fruit|berries|honey|mushroom)/iu],
  ["bakery", /\b(?:bread|lavash|bakery|pastry|cake|gata|baked)/iu],
  ["grocery", /\b(?:flour|grain|cereal|pasta|macaroni|rice|buckwheat|vegetable oil|sunflower oil|olive oil|spice|seasoning|salt|sugar|canned|preserve|sauce|ketchup|mayonnaise|jam|egg)/iu],
  ["sweets", /\b(?:chocolate|candy|candies|confection|sweet|cookie|biscuit|wafer|gozinaki|sujukh|halva)/iu],
  ["snacks", /\b(?:chips|crisps|crackers|nuts|seeds|popcorn|snack)/iu],
  ["frozen", /\b(?:frozen|ice-?cream|dumpling|pelmeni|khinkali)/iu],
  ["drinks", /\b(?:mineral water|drinking water|water\b|juice|soft drink|lemonade|soda|beverage|compote)/iu],
  ["coffee-tea", /\b(?:coffee|tea)\b/iu],
  ["alcohol", /\b(?:wine|brandy|cognac|vodka|beer|spirits|liqueur|alcohol)/iu],
  ["baby", /\b(?:baby|diaper|nappy|infant)/iu],
  ["household", /\b(?:detergent|washing powder|cleaning|bleach|household chemical|toilet paper|paper towel|napkin|soap\b)/iu],
  ["hygiene", /\b(?:shampoo|cosmetic|toothpaste|hygiene|perfum|deodorant|sanitary|personal care)/iu],
  ["homeware", /\b(?:kitchenware|tableware|dishes|cookware|disposable|packaging|plastic bag|foil|household goods)/iu],
  ["pet", /\b(?:pet food|pet goods|animal feed for pets|cat food|dog food|zoo goods|pets)/iu],
];

/**
 * Supermarket aisles a Spyur category name belongs to, or [] when the category is not about making,
 * importing or wholesaling everyday goods (shops, services and equipment are left out).
 *
 * @example categoryAisles("Cheese (production) (selling)") // ["dairy"]
 */
export function categoryAisles(name: string): string[] {
  if (!/production|manufactur|import|wholesale|distribut|processing/iu.test(name)) return [];
  if (/equipment|machiner|repair|service|design|consult|spare part|raw material for|laborator/iu.test(name)) return [];
  return CATEGORY_AISLES.filter(([, re]) => re.test(name)).map(([a]) => a);
}

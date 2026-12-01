import { applyText, count, debounce, el, getJson, initialLang, type Lang, money, setupLang } from "./common.ts";
import * as S from "./search.ts";

const PAGE = 50;
const EXAMPLES = { hy: ["սուրճ", "մակարոն", "ձեթ", "պանիր", "շոկոլադ", "Frosch"], en: ["coffee", "Lavazza", "Barilla", "Frosch", "Nutella", "Mutti"] };
const TEXT = {
  hy: {
    home: "← Colombo նախագծեր", other: "EN", tabSuppliers: "Մատակարարներ", tabPrices: "Գներ",
    title: "Գներ՝ արտադրողներից և ներմուծողներից",
    lead: "Ներմուծողների, արտադրողների և սուպերմարկետների հրապարակած գները մեկ տեղում։ Համեմատեք մեկ կգ-ի կամ լիտրի գինը։",
    search: "Որոնել ապրանք", placeholder: "Ապրանք, ապրանքանիշ կամ վաճառող…", clear: "Մաքրել",
    sortLabel: "Դասավորել", sort: { unit: "Էժան՝ մեկ կգ/լ", price: "Էժան՝ մեկ հատ", name: "Ըստ անվան" },
    sellerLabel: "Վաճառող", allSellers: "Բոլոր վաճառողները",
    all: "Բոլորը", kinds: { importer: "Ներմուծողներ", producer: "Արտադրողներ", supermarket: "Սուպերմարկետներ" },
    kind: { importer: "ներմուծող", producer: "արտադրող", "supermarket-import": "սուպերմարկետի ներմուծում", supermarket: "սուպերմարկետ" },
    found: (n: string) => `${n} արդյունք`, more: (n: number, left: string) => `Ցույց տալ ևս ${n} (մնաց ${left})`,
    none: (q: string) => `«${q}» հարցմամբ ոչինչ չգտնվեց։`, noneHint: "Փորձեք ավելի կարճ բառ, այլ ուղղագրություն կամ հանեք ֆիլտրը։",
    start: (n: string, s: number) => `${n} ապրանք ${s} վաճառողից։ Սկսեք գրել կամ փորձեք՝`,
    loading: "Գները բեռնվում են…", per: { kg: "կգ", l: "լ", pcs: "հատ" }, pack: "գինը",
    generated: (d: string) => `Գները կարդացվել են՝ ${d}`,
    footer: "Գները վերցված են վաճառողների կայքերից և կարող են փոխվել։ Մեծածախ գների համար դիմեք մատակարարին։",
    error: "Տվյալները չհաջողվեց բեռնել։ Թարմացրեք էջը։", shortcut: "Սեղմեք / որոնելու համար",
  },
  en: {
    home: "← Colombo projects", other: "ՀՅ", tabSuppliers: "Suppliers", tabPrices: "Prices",
    title: "Prices from producers and importers",
    lead: "Prices published by Armenian importers, producers and supermarkets in one place. Compare the price per kg or litre.",
    search: "Search products", placeholder: "Product, brand or seller…", clear: "Clear",
    sortLabel: "Sort", sort: { unit: "Cheapest per kg/l", price: "Cheapest per item", name: "Name" },
    sellerLabel: "Seller", allSellers: "All sellers",
    all: "All", kinds: { importer: "Importers", producer: "Producers", supermarket: "Supermarkets" },
    kind: { importer: "importer", producer: "producer", "supermarket-import": "supermarket import", supermarket: "supermarket" },
    found: (n: string) => `${n} results`, more: (n: number, left: string) => `Show ${n} more (${left} left)`,
    none: (q: string) => `Nothing found for “${q}”.`, noneHint: "Try a shorter word, another spelling, or remove a filter.",
    start: (n: string, s: number) => `${n} products from ${s} sellers. Start typing or try:`,
    loading: "Loading prices…", per: { kg: "kg", l: "l", pcs: "pc" }, pack: "price",
    generated: (d: string) => `Prices read: ${d}`,
    footer: "Prices are taken from the sellers' websites and may change. Ask the supplier for wholesale prices.",
    error: "Could not load the data. Please reload the page.", shortcut: "Press / to search",
  },
};

const state = {
  lang: initialLang() as Lang,
  data: null as S.Data | null,
  products: [] as S.Product[],
  query: S.fromParams(new URLSearchParams(location.search)),
  limit: PAGE,
};
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLInputElement>("q");

function syncUrl(push: boolean): void {
  const params = S.toParams(state.query, state.lang).toString();
  const url = `${location.pathname}${params ? `?${params}` : ""}`;
  if (url !== `${location.pathname}${location.search}`) history[push ? "pushState" : "replaceState"](null, "", url);
  const suppliers = new URLSearchParams();
  if (state.query.q.trim()) suppliers.set("q", state.query.q.trim());
  if (state.lang === "en") suppliers.set("lang", "en");
  $<HTMLAnchorElement>("tab-suppliers").href = `suppliers.html${suppliers.size ? `?${suppliers}` : ""}`;
}

/** Name with the query's words marked. */
function marked(name: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  for (const [part, hit] of S.highlight(name, state.query.q)) frag.append(hit ? el("mark", {}, part) : part);
  return frag;
}

/** The seller's own product image, loaded lazily; a neutral tile when there is none or it fails. */
function thumb(p: S.Product): HTMLElement {
  const box = el("a", { className: "thumb", href: p.url, target: "_blank", rel: "noopener", tabIndex: -1, attrs: { "aria-hidden": "true" } });
  if (p.image) {
    const img = el("img", { src: p.image, alt: "", loading: "lazy", decoding: "async", width: 72, height: 72, referrerPolicy: "no-referrer" });
    img.addEventListener("error", () => img.remove(), { once: true });
    box.append(img);
  }
  return box;
}

function result(p: S.Product): HTMLLIElement {
  const t = TEXT[state.lang];
  const seller = state.data!.sellers[p.seller]!;
  const per = p.unit ? t.per[p.unit as keyof typeof t.per] ?? p.unit : "";
  return el("li", { className: "result" },
    thumb(p),
    el("a", { className: "name", href: p.url, target: "_blank", rel: "noopener" }, marked(p.name)),
    el("div", { className: "prices" },
      p.unit_price != null
        ? el("span", { className: "unit" }, el("strong", {}, `${money(state.lang, p.unit_price)} ֏`), ` / ${per}`)
        : null,
      el("span", { className: p.unit_price != null ? "pack muted" : "unit" },
        p.unit_price != null ? `${t.pack} ${money(state.lang, p.price)} ֏` : el("strong", {}, `${money(state.lang, p.price)} ֏`))),
    el("div", { className: "meta" },
      el("span", { className: `seller k-${p.kind}` }, seller.name),
      el("span", { className: "muted" }, t.kind[seller.kind as keyof typeof t.kind] ?? seller.kind),
      p.category ? el("span", { className: "muted" }, p.category) : null));
}

function chip(label: string, n: number | null, on: boolean, onClick: () => void): HTMLButtonElement {
  return el("button", { type: "button", className: on ? "chip on" : "chip", onclick: onClick, attrs: { "aria-pressed": String(on) } },
    label, n != null ? el("span", { className: "n" }, count(state.lang, n)) : null);
}

function setQuery(change: Partial<S.Query>, push = false): void {
  state.query = { ...state.query, ...change };
  state.limit = PAGE;
  syncUrl(push);
  renderResults();
}

function renderFilters(facets: ReturnType<typeof S.facets>): void {
  const t = TEXT[state.lang], q = state.query;
  const total = Object.values(facets.kinds).reduce((a, b) => a + b, 0);
  $("kinds").replaceChildren(
    chip(t.all, total, !q.kind, () => setQuery({ kind: "", seller: "" })),
    ...(["importer", "producer", "supermarket"] as const).map((k) =>
      chip(t.kinds[k], facets.kinds[k] ?? 0, q.kind === k, () => setQuery({ kind: q.kind === k ? "" : k, seller: "" }))));
  const sellers = Object.entries(state.data!.sellers).filter(([, s]) => s.count && (!q.kind || S.kindOf(s.kind) === q.kind));
  const select = $<HTMLSelectElement>("seller");
  select.replaceChildren(el("option", { value: "" }, t.allSellers),
    ...sellers.map(([k, s]) => el("option", { value: k, selected: k === q.seller }, `${s.name} (${count(state.lang, facets.sellers[k] ?? 0)})`)));
}

function renderEmptyStart(): void {
  const t = TEXT[state.lang];
  const sellers = Object.values(state.data!.sellers).filter((s) => s.count).length;
  $("status").replaceChildren(
    el("p", {}, t.start(count(state.lang, state.products.length), sellers)),
    el("div", { className: "examples" }, ...EXAMPLES[state.lang].map((w) =>
      el("button", { type: "button", className: "chip", onclick: () => { input.value = w; setQuery({ q: w }, true); } }, w))));
}

function renderResults(): void {
  const t = TEXT[state.lang], q = state.query;
  renderFilters(S.facets(state.products, q.q));
  $<HTMLSelectElement>("sort").value = q.sort;
  $("clear").hidden = !q.q;
  const list = $("results"), more = $<HTMLButtonElement>("more");
  if (!q.q.trim() && !q.kind && !q.seller) {
    $("count").textContent = "";
    list.replaceChildren();
    more.hidden = true;
    renderEmptyStart();
    return;
  }
  const found = S.search(state.products, q);
  $("count").textContent = t.found(count(state.lang, found.length));
  $("status").replaceChildren(...(found.length ? [] : [el("p", {}, el("strong", {}, t.none(q.q))), el("p", { className: "muted" }, t.noneHint)]));
  list.replaceChildren(...found.slice(0, state.limit).map(result));
  const left = found.length - state.limit;
  more.hidden = left <= 0;
  more.textContent = t.more(Math.min(PAGE, left), count(state.lang, left));
}

function render(): void {
  const t = TEXT[state.lang];
  applyText(state.lang, t);
  $("lang").textContent = t.other;
  input.placeholder = t.placeholder;
  input.setAttribute("aria-keyshortcuts", "/");
  for (const o of $<HTMLSelectElement>("sort").options) o.textContent = t.sort[o.value as S.Sort];
  syncUrl(false);
  if (!state.data) return;
  const dates = [...new Set(Object.values(state.data.sellers).map((s) => s.fetched_at.slice(0, 10)))].sort().join(", ");
  $("generated").textContent = t.generated(dates);
  renderResults();
}

function wire(): void {
  setupLang(state, render);
  input.value = state.query.q;
  const typed = debounce(() => setQuery({ q: input.value }), 150);
  input.addEventListener("input", typed);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && input.value) { input.value = ""; setQuery({ q: "" }); }
  });
  $("clear").addEventListener("click", () => { input.value = ""; setQuery({ q: "" }); input.focus(); });
  $("sort").addEventListener("change", (e) => setQuery({ sort: (e.target as HTMLSelectElement).value as S.Sort }));
  $("seller").addEventListener("change", (e) => setQuery({ seller: (e.target as HTMLSelectElement).value }));
  $("more").addEventListener("click", () => { state.limit += PAGE; renderResults(); });
  document.addEventListener("keydown", (e) => {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
    if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); input.focus(); input.select(); }
  });
  window.addEventListener("popstate", () => {
    state.query = S.fromParams(new URLSearchParams(location.search));
    input.value = state.query.q;
    state.limit = PAGE;
    if (state.data) renderResults();
  });
}

async function main(): Promise<void> {
  wire();
  render();
  $("status").replaceChildren(el("p", { className: "loading" }, TEXT[state.lang].loading));
  $("main").setAttribute("aria-busy", "true");
  state.data = await getJson<S.Data>("data/products.json");
  $("main").removeAttribute("aria-busy");
  if (!state.data) {
    $("status").replaceChildren(el("p", { className: "error" }, TEXT[state.lang].error));
    return;
  }
  state.products = S.load(state.data);
  render();
}

void main();

import { applyText, count, debounce, el, getJson, initialLang, type Lang, setupLang } from "./common.ts";
import * as D from "./directory.ts";

const TEXT = {
  hy: {
    home: "← Colombo նախագծեր", other: "EN", tabSuppliers: "Մատակարարներ", tabPrices: "Գներ",
    title: "Գնեք անմիջապես արտադրողից և ներմուծողից",
    lead: "Ընտրեք բաժինը կամ գրեք՝ ինչ եք ուզում գնել։ Հեռախոսներն ու կայքերը ստուգված են ընկերությունների սեփական կայքերում։",
    search: "Ի՞նչ եք ուզում գնել", placeholder: "Օր.՝ պանիր, սուրճ, տակդիր, Nivea…", clear: "Մաքրել",
    pub: (n: string) => `Միայն նրանք, ովքեր վաճառում են տնային գնորդին (${n})`,
    kindLabel: "Մատակարարի տեսակ", all: "Բոլորը", kinds: { producer: "Հայկական արտադրող", importer: "Ներմուծող" },
    kind: { producer: "Արտադրող", importer: "Ներմուծող" },
    aislesTitle: "Բաժիններ", allAisles: "Բոլոր բաժինները",
    found: (n: string) => `${n} մատակարար`, reset: "Մաքրել ֆիլտրերը",
    none: (q: string) => (q ? `«${q}» հարցմամբ մատակարար դեռ չունենք։` : "Այս ֆիլտրերով մատակարար չկա։"),
    noneHint: "Փորձեք այլ բառ կամ բաժին, կամ մաքրեք ֆիլտրերը։",
    prices: (q: string) => `Տեսնել «${q}»-ի գները →`,
    sellsHome: "Վաճառում է տնային գնորդին", noHome: "Տնային գնորդին չի վաճառում", order: "Պատվիրել առցանց", call: "Զանգել", site: "Կայք", contact: "Կապի էջ", write: "Գրել",
    loading: "Մատակարարները բեռնվում են…",
    footer: "Գնելուց առաջ ճշտեք գինը, նվազագույն պատվերը և առաքումը անմիջապես մատակարարից։",
    checked: (d: string) => `Կոնտակտները ստուգվել են՝ ${d}`, error: "Տվյալները չհաջողվեց բեռնել։ Թարմացրեք էջը։",
  },
  en: {
    home: "← Colombo projects", other: "ՀՅ", tabSuppliers: "Suppliers", tabPrices: "Prices",
    title: "Buy directly from producers and importers",
    lead: "Pick an aisle or type what you want to buy. Phone numbers and websites are checked on each company's own site.",
    search: "What do you want to buy?", placeholder: "e.g. cheese, coffee, diapers, Nivea…", clear: "Clear",
    pub: (n: string) => `Only those who sell to households (${n})`,
    kindLabel: "Supplier type", all: "All", kinds: { producer: "Made in Armenia", importer: "Importers" },
    kind: { producer: "Producer", importer: "Importer" },
    aislesTitle: "Aisles", allAisles: "All aisles",
    found: (n: string) => `${n} suppliers`, reset: "Clear filters",
    none: (q: string) => (q ? `No supplier for “${q}” yet.` : "No supplier matches these filters."),
    noneHint: "Try another word or aisle, or clear the filters.",
    prices: (q: string) => `See prices for “${q}” →`,
    sellsHome: "Sells to households", noHome: "Does not sell to households", order: "Order online", call: "Call", site: "Website", contact: "Contact page", write: "Email",
    loading: "Loading suppliers…",
    footer: "Before buying, confirm the price, minimum order and delivery with the supplier.",
    checked: (d: string) => `Contacts checked: ${d}`, error: "Could not load the data. Please reload the page.",
  },
};

const state = { lang: initialLang() as Lang, data: null as D.Data | null, items: [] as D.Indexed[], query: D.fromParams(new URLSearchParams(location.search)) };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLInputElement>("q");
const ext = (href: string, className: string, ...children: (Node | string)[]) =>
  el("a", { className, href, target: "_blank", rel: "noopener" }, ...children);

function syncUrl(push: boolean): void {
  const params = D.toParams(state.query, state.lang).toString();
  const url = `${location.pathname}${params ? `?${params}` : ""}`;
  if (url !== `${location.pathname}${location.search}`) history[push ? "pushState" : "replaceState"](null, "", url);
  const prices = new URLSearchParams();
  if (state.query.q.trim()) prices.set("q", state.query.q.trim());
  if (state.lang === "en") prices.set("lang", "en");
  $<HTMLAnchorElement>("tab-prices").href = `index.html${prices.size ? `?${prices}` : ""}`;
}

function setQuery(change: Partial<D.Query>, push = false): void {
  state.query = { ...state.query, ...change };
  syncUrl(push);
  renderResults();
}

/** Ways to reach the supplier, the likeliest first: their shop for households, else a call. */
function actions(s: D.Supplier): HTMLElement {
  const t = TEXT[state.lang];
  const [first, ...more] = s.phones;
  const shop = s.retail?.public ? s.retail.shop : undefined;
  return el("div", { className: "actions" },
    shop ? ext(shop, "action primary", t.order) : null,
    first ? el("a", { className: shop ? "action" : "action primary", href: D.telHref(first), attrs: { "aria-label": `${t.call} ${first}` } }, `☎ ${first}`) : null,
    ...more.map((p) => el("a", { className: "action", href: D.telHref(p), attrs: { "aria-label": `${t.call} ${p}` } }, `☎ ${p}`)),
    ...s.emails.map((m) => el("a", { className: "action", href: `mailto:${m}`, attrs: { "aria-label": `${t.write} ${m}` } }, `✉ ${m}`)),
    ext(s.site, "action", t.site),
    s.contact ? ext(s.contact, "action", t.contact) : null);
}

function card(s: D.Supplier): HTMLLIElement {
  const t = TEXT[state.lang];
  const aisles = (s.aisles ?? []).flatMap((k) => D.aisleOf(k) ?? []);
  return el("li", { className: s.retail?.public ? "supplier home" : "supplier" },
    el("div", { className: "supplier-head" },
      el("h2", {}, s.name[state.lang]),
      el("span", { className: `badge k-${s.kind}` }, t.kind[s.kind])),
    aisles.length ? el("p", { className: "tags" }, ...aisles.map((a) =>
      el("button", { type: "button", className: "tag", onclick: () => pickAisle(a.key) }, el("span", { attrs: { "aria-hidden": "true" } }, a.icon), ` ${a[state.lang]}`))) : null,
    el("p", { className: "sells" }, s.sells[state.lang]),
    s.brands?.length ? el("p", { className: "muted small" }, s.brands.join(" · ")) : null,
    s.retail ? el("p", { className: s.retail.public ? "retail" : "retail no" }, el("strong", {}, s.retail.public ? `✓ ${t.sellsHome}` : t.noHome),
      s.retail.note ? ` — ${s.retail.note[state.lang]}` : "") : null,
    actions(s));
}

function pickAisle(key: string): void {
  setQuery({ aisle: state.query.aisle === key ? "" : key }, true);
  $("aisles-h").scrollIntoView({ block: "nearest" });
}

function aisleTile(label: string, icon: string, n: number, on: boolean, onClick: () => void): HTMLButtonElement {
  return el("button", { type: "button", className: on ? "aisle on" : "aisle", onclick: onClick, disabled: !n && !on, attrs: { "aria-pressed": String(on) } },
    el("span", { className: "aisle-icon", attrs: { "aria-hidden": "true" } }, icon),
    el("span", { className: "aisle-name" }, label),
    el("span", { className: "n" }, count(state.lang, n)));
}

function renderFilters(f: ReturnType<typeof D.facets>): void {
  const t = TEXT[state.lang], q = state.query;
  const anyAisle = state.items.filter((i) => D.matches(i.s, i.text, q, "aisle")).length;
  $("aisles").setAttribute("aria-label", t.aislesTitle);
  $("aisles").replaceChildren(
    aisleTile(t.allAisles, "🛒", anyAisle, !q.aisle, () => setQuery({ aisle: "" }, true)),
    ...D.AISLES.filter((a) => !q.q.trim() || (f.aisles[a.key] ?? 0) > 0 || q.aisle === a.key).map((a) => aisleTile(a[state.lang], a.icon, f.aisles[a.key] ?? 0, q.aisle === a.key, () => pickAisle(a.key))));
  const chip = (key: D.Query["kind"], label: string, n: number) => {
    const on = key === q.kind;
    return el("button", { type: "button", className: on ? "chip on" : "chip", attrs: { "aria-pressed": String(on) },
      onclick: () => setQuery({ kind: key }) }, label, el("span", { className: "n" }, count(state.lang, n)));
  };
  $("kinds").setAttribute("aria-label", t.kindLabel);
  $("kinds").replaceChildren(chip("", t.all, f.kinds.producer + f.kinds.importer),
    chip("producer", t.kinds.producer, f.kinds.producer), chip("importer", t.kinds.importer, f.kinds.importer));
  $("pub-wrap").hidden = !f.pub && !q.pub;
  $<HTMLInputElement>("pub").checked = q.pub;
  $("pub-label").textContent = t.pub(count(state.lang, f.pub));
}

function renderResults(): void {
  if (!state.data) return;
  const t = TEXT[state.lang], q = state.query;
  renderFilters(D.facets(state.items, q));
  $("clear").hidden = !q.q;
  const shown = D.filter(state.items, q, state.lang);
  const filtered = Boolean(q.q.trim() || q.aisle || q.kind || q.pub);
  $("count").textContent = t.found(count(state.lang, shown.length));
  $("reset").hidden = !filtered;
  const priceLink = q.q.trim() ? el("a", { className: "price-link", href: $<HTMLAnchorElement>("tab-prices").href }, t.prices(q.q.trim())) : null;
  const empty = shown.length ? [] : [el("p", {}, el("strong", {}, t.none(q.q.trim()))), el("p", { className: "muted" }, t.noneHint)];
  $("status").replaceChildren(...empty, ...(priceLink ? [priceLink] : []));
  $("list").replaceChildren(...shown.map(card));
}

function render(): void {
  const t = TEXT[state.lang];
  applyText(state.lang, t);
  $("lang").textContent = t.other;
  input.placeholder = t.placeholder;
  input.setAttribute("aria-keyshortcuts", "/");
  syncUrl(false);
  if (state.data) $("checked").textContent = t.checked(state.data.checked);
  renderResults();
}

function wire(): void {
  setupLang(state, render);
  input.value = state.query.q;
  input.addEventListener("input", debounce(() => setQuery({ q: input.value }), 120));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && input.value) { input.value = ""; setQuery({ q: "" }); }
  });
  $("clear").addEventListener("click", () => { input.value = ""; setQuery({ q: "" }); input.focus(); });
  $("pub").addEventListener("change", (e) => setQuery({ pub: (e.target as HTMLInputElement).checked }));
  $("reset").addEventListener("click", () => { input.value = ""; setQuery({ ...D.EMPTY }, true); });
  document.addEventListener("keydown", (e) => {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
    if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); input.focus(); input.select(); }
  });
  window.addEventListener("popstate", () => {
    state.query = D.fromParams(new URLSearchParams(location.search));
    input.value = state.query.q;
    renderResults();
  });
}

async function main(): Promise<void> {
  wire();
  render();
  $("status").replaceChildren(el("p", { className: "loading" }, TEXT[state.lang].loading));
  $("main").setAttribute("aria-busy", "true");
  state.data = await getJson<D.Data>("data/suppliers.json");
  $("main").removeAttribute("aria-busy");
  if (!state.data) {
    $("status").replaceChildren(el("p", { className: "error" }, TEXT[state.lang].error));
    return;
  }
  state.items = D.index(state.data);
  render();
}

void main();

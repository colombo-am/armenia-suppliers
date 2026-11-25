import { initialLang, el, money, setupLang } from "./common.js";

const LIMIT = 200;
const TEXT = {
  hy: {
    home: "← Colombo նախագծեր", other: "EN", suppliersLink: "Մատակարարներ",
    title: "Գների որոնում",
    lead: "Ներմուծողների, արտադրողների և սուպերմարկետների հրապարակած գները մեկ որոնման մեջ՝ յուրաքանչյուրը վաճառողի էջի հղումով։",
    search: "Որոնել ապրանք", placeholder: "Օր.՝ սուրճ, մակարոն, Frosch…",
    sortLabel: "Դասավորել՝ ", sort: { unit: "գինը մեկ կգ/լ", price: "գինը", name: "անունը" },
    all: "Բոլորը", kinds: { importer: "ներմուծող", producer: "արտադրող", "supermarket-import": "սուպերմարկետի ներմուծում", supermarket: "սուպերմարկետ" },
    count: (total) => (total > LIMIT ? `${total} արդյունք, ցուցադրվում է առաջին ${LIMIT}-ը` : `${total} արդյունք`),
    per: { kg: "կգ", l: "լ", pcs: "հատ" },
    generated: (d) => `Գները կարդացվել են՝ ${d}`,
    footer: "Գները վերցված են վաճառողների կայքերից. դրանք կարող են փոխվել։ Մեծածախ գների համար դիմեք մատակարարին։",
    error: "Տվյալները չհաջողվեց բեռնել։",
  },
  en: {
    home: "← Colombo projects", other: "ՀՅ", suppliersLink: "Suppliers",
    title: "Price search",
    lead: "Prices published by Armenian importers, producers and supermarkets in one search, each linked to the seller's own page.",
    search: "Search products", placeholder: "e.g. coffee, pasta, Frosch…",
    sortLabel: "Sort by ", sort: { unit: "price per kg/l", price: "price", name: "name" },
    all: "All", kinds: { importer: "importer", producer: "producer", "supermarket-import": "supermarket import", supermarket: "supermarket" },
    count: (total) => (total > LIMIT ? `${total} results, showing the first ${LIMIT}` : `${total} results`),
    per: { kg: "kg", l: "l", pcs: "pc" },
    generated: (d) => `Prices read: ${d}`,
    footer: "Prices are taken from the sellers' websites and may change. Ask the supplier for wholesale prices.",
    error: "Could not load the data.",
  },
};
const state = { lang: initialLang(), data: null, rows: [], seller: "", sort: "unit" };

/** Lower case with Armenian "և" spelled out, so "եվ" and "և" both match. */
const norm = (s) => s.toLocaleLowerCase("hy").replaceAll("և", "եվ");

/** Products whose name, seller or category contains every word of the query. */
function search(query) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  return state.rows.filter((r) => (!state.seller || r.seller === state.seller) && words.every((w) => r.text.includes(w)));
}

const ORDER = {
  unit: (a, b) => (a.unit_price ?? Infinity) - (b.unit_price ?? Infinity) || a.price - b.price,
  price: (a, b) => a.price - b.price,
  name: (a, b) => a.name.localeCompare(b.name, "hy"),
};

function result(r) {
  const t = TEXT[state.lang];
  const seller = state.data.sellers[r.seller];
  return el("li", {},
    el("a", { className: "name", href: r.url, target: "_blank", rel: "noopener" }, r.name),
    el("div", { className: "line" },
      el("span", { className: "price" }, `${money(state.lang, r.price)} ֏`),
      r.unit_price != null ? el("span", { className: "muted" }, `${money(state.lang, r.unit_price)} ֏/${t.per[r.unit] ?? r.unit}`) : null,
      el("span", { className: `kind ${r.seller}` }, `${seller.name} · ${t.kinds[seller.kind]}`)));
}

function renderResults() {
  const t = TEXT[state.lang];
  const found = search(document.getElementById("q").value).sort(ORDER[state.sort]);
  document.getElementById("count").textContent = t.count(found.length);
  document.getElementById("results").replaceChildren(...found.slice(0, LIMIT).map(result));
}

function renderSellers() {
  const t = TEXT[state.lang];
  const chip = (key, label) => el("button", { type: "button", className: key === state.seller ? "on" : "", ariaPressed: String(key === state.seller),
    onclick: () => { state.seller = key; renderSellers(); renderResults(); } }, label);
  document.getElementById("sellers").replaceChildren(chip("", t.all),
    ...Object.entries(state.data.sellers).filter(([, s]) => s.count).map(([k, s]) => chip(k, `${s.name} (${s.count})`)));
}

function render() {
  const t = TEXT[state.lang];
  document.documentElement.lang = state.lang;
  document.querySelectorAll("[data-t]").forEach((n) => { n.textContent = t[n.dataset.t]; });
  document.getElementById("lang").textContent = t.other;
  document.getElementById("q").placeholder = t.placeholder;
  for (const o of document.getElementById("sort").options) o.textContent = t.sort[o.value];
  if (!state.data) return;
  const dates = [...new Set(Object.values(state.data.sellers).map((s) => s.fetched_at.slice(0, 10)))].join(", ");
  document.getElementById("generated").textContent = t.generated(dates);
  renderSellers();
  renderResults();
}

async function main() {
  setupLang(state, render);
  document.getElementById("q").addEventListener("input", renderResults);
  document.getElementById("sort").addEventListener("change", (e) => { state.sort = e.target.value; renderResults(); });
  try {
    const res = await fetch("data/products.json");
    if (!res.ok) throw new Error(res.status);
    state.data = await res.json();
  } catch {
    document.getElementById("error").hidden = false;
    return;
  }
  const f = state.data.fields;
  state.rows = state.data.products.map((p) => {
    const r = Object.fromEntries(f.map((k, i) => [k, p[i]]));
    r.text = norm(`${r.name} ${state.data.sellers[r.seller].name} ${r.category ?? ""}`);
    return r;
  });
  render();
}

main();

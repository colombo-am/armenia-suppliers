const SHOPS = ["yerevan-city", "sas"];
const TEXT = {
  hy: {
    home: "← Colombo նախագծեր", other: "EN",
    title: "Հիմնական ապրանքների գները",
    lead: "Ամենօրյա ապրանքների ամենացածր գինը մեկ կգ կամ լիտրի համար Yerevan City և SAS խանութներում՝ յուրաքանչյուրը խանութի էջի հղումով։",
    note: "Համեմատվում են նման ապրանքներ, ոչ թե նույն ապրանքը։ Բացեք տողը՝ տեսնելու յուրաքանչյուր խանութի երեք ամենաէժան տարբերակները։ SAS-ից կարդացվում է յուրաքանչյուր բաժնի միայն առաջին էջը։",
    item: "Ապրանք", diff: "Տարբերություն", none: "չի գտնվել",
    cheaper: (shop, pct) => `${shop}-ը՝ ${pct}%-ով էժան`, same: "նույն գինը",
    matched: (n) => `${n} համընկնող ապրանք`,
    summary: (a, b, n) => `${n} ապրանքից Yerevan City-ն էժան է ${a}-ում, SAS-ը՝ ${b}-ում։`,
    per: { kg: "կգ", l: "լ" }, shelf: "գինը դարակին",
    generated: (d) => `Գները կարդացվել են՝ ${d}`,
    footer: "Գները վերցված են խանութների կայքերից համեմատության համար. դրանք կարող են տարբերվել խանութում։",
    error: "Տվյալները չհաջողվեց բեռնել։",
  },
  en: {
    home: "← Colombo projects", other: "ՀՅ",
    title: "Staple prices",
    lead: "Cheapest price per kg or litre of everyday staples at Yerevan City and SAS, each linked to the shop's product page.",
    note: "Similar products are compared, not the same product. Open a row to see each shop's three cheapest options. Only the first page of each SAS section is read.",
    item: "Item", diff: "Difference", none: "not found",
    cheaper: (shop, pct) => `${shop} ${pct}% cheaper`, same: "same price",
    matched: (n) => `${n} matching products`,
    summary: (a, b, n) => `Of ${n} items, Yerevan City is cheaper for ${a} and SAS for ${b}.`,
    per: { kg: "kg", l: "l" }, shelf: "shelf price",
    generated: (d) => `Prices read: ${d}`,
    footer: "Prices are taken from the shops' websites for comparison and may differ in store.",
    error: "Could not load the data.",
  },
};
const NAMES = { "yerevan-city": "Yerevan City", sas: "SAS" };
const state = { lang: initialLang(), basket: null };

/** Language from ?lang=, then the saved choice, then Armenian. */
function initialLang() {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "en" || q === "hy") return q;
  try { return localStorage.getItem("lang") === "en" ? "en" : "hy"; } catch { return "hy"; }
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

const money = (v) => new Intl.NumberFormat(state.lang === "hy" ? "hy-AM" : "en-GB", { maximumFractionDigits: 0 }).format(v);
const perUnit = (o) => `${money(o.unit_price)} ֏/${TEXT[state.lang].per[o.unit] ?? o.unit}`;

/** The cheaper shop and by how many percent, or null when either shop has no offer. */
function compare(item) {
  const [a, b] = SHOPS.map((s) => item.shops[s].offers[0]?.unit_price);
  if (a == null || b == null) return null;
  if (a === b) return { shop: null, pct: 0 };
  const [lo, hi, shop] = a < b ? [a, b, SHOPS[0]] : [b, a, SHOPS[1]];
  return { shop, pct: Math.round((1 - lo / hi) * 100) };
}

function cell(item, shop, winner) {
  const t = TEXT[state.lang];
  const { matched, offers } = item.shops[shop];
  if (!offers.length) return el("td", { className: "muted" }, t.none);
  const best = offers[0];
  return el("td", { className: winner === shop ? "win" : "" },
    el("span", { className: "unit" }, perUnit(best)),
    el("details", {},
      el("summary", { className: "small" }, t.matched(matched)),
      el("ol", { className: "offers" }, ...offers.map((o) => el("li", {},
        el("a", { href: o.url, target: "_blank", rel: "noopener" }, o.name),
        el("span", { className: "muted" }, ` · ${perUnit(o)} · ${t.shelf} ${money(o.price)} ֏`))))));
}

function renderRows() {
  const t = TEXT[state.lang];
  const rows = state.basket.items.map((item) => {
    const c = compare(item);
    return el("tr", {},
      el("th", { scope: "row" }, item[state.lang]),
      ...SHOPS.map((s) => cell(item, s, c?.shop)),
      el("td", { className: "small" }, !c ? "–" : c.shop ? t.cheaper(NAMES[c.shop], c.pct) : t.same));
  });
  document.getElementById("rows").replaceChildren(...rows);
  const wins = state.basket.items.map(compare).filter(Boolean);
  document.getElementById("summary").textContent =
    t.summary(wins.filter((c) => c.shop === SHOPS[0]).length, wins.filter((c) => c.shop === SHOPS[1]).length, wins.length);
}

function render() {
  const t = TEXT[state.lang];
  document.documentElement.lang = state.lang;
  document.querySelectorAll("[data-t]").forEach((n) => { n.textContent = t[n.dataset.t]; });
  document.getElementById("lang").textContent = t.other;
  if (!state.basket) return;
  const dates = [...new Set(Object.values(state.basket.fetched_at).map((d) => d.slice(0, 10)))].join(", ");
  document.getElementById("generated").textContent = t.generated(dates);
  renderRows();
}

async function main() {
  render();
  document.getElementById("lang").addEventListener("click", () => {
    state.lang = state.lang === "hy" ? "en" : "hy";
    try { localStorage.setItem("lang", state.lang); } catch { /* storage unavailable */ }
    render();
  });
  try {
    const res = await fetch("data/basket.json");
    if (!res.ok) throw new Error(res.status);
    state.basket = await res.json();
  } catch {
    document.getElementById("error").hidden = false;
    return;
  }
  render();
}

main();

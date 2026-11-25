import { initialLang, el, setupLang } from "./common.js";

const TEXT = {
  hy: {
    back: "← Գների որոնում", other: "EN", title: "Մատակարարներ",
    lead: "Ներմուծողներ և արտադրողներ, որոնք գները կայքում չեն հրապարակում։ Մեծածախ գնացուցակի համար դիմեք նրանց անմիջապես։",
    all: "Բոլորը", kinds: { importer: "Ներմուծողներ", producer: "Արտադրողներ" }, kind: { importer: "ներմուծող", producer: "արտադրող" },
    site: "Կայք", contact: "Կապ", count: (n) => `${n} մատակարար`,
    checked: (d) => `Կոնտակտները ստուգվել են ընկերությունների կայքերում՝ ${d}`, error: "Տվյալները չհաջողվեց բեռնել։",
  },
  en: {
    back: "← Price search", other: "ՀՅ", title: "Suppliers",
    lead: "Importers and producers that do not publish prices online. Contact them directly for a wholesale price list.",
    all: "All", kinds: { importer: "Importers", producer: "Producers" }, kind: { importer: "importer", producer: "producer" },
    site: "Website", contact: "Contact page", count: (n) => `${n} suppliers`,
    checked: (d) => `Contacts checked on the companies' own websites: ${d}`, error: "Could not load the data.",
  },
};
const state = { lang: initialLang(), data: null, kind: "" };

function card(s) {
  const t = TEXT[state.lang];
  const link = (href, text) => el("a", { href, target: "_blank", rel: "noopener" }, text);
  return el("li", {},
    el("h2", {}, s.name[state.lang]),
    el("p", { className: "muted small" }, `${t.kind[s.kind]} · ${s.sells[state.lang]}`),
    el("div", { className: "links" },
      link(s.site, t.site),
      s.contact ? link(s.contact, t.contact) : null,
      ...s.phones.map((p) => el("a", { href: `tel:${p.replace(/\s+/g, "")}` }, p)),
      ...s.emails.map((m) => el("a", { href: `mailto:${m}` }, m))));
}

function render() {
  const t = TEXT[state.lang];
  document.documentElement.lang = state.lang;
  document.querySelectorAll("[data-t]").forEach((n) => { n.textContent = t[n.dataset.t]; });
  document.getElementById("lang").textContent = t.other;
  if (!state.data) return;
  const chip = (key, label) => el("button", { type: "button", className: key === state.kind ? "on" : "", ariaPressed: String(key === state.kind),
    onclick: () => { state.kind = key; render(); } }, label);
  document.getElementById("kinds").replaceChildren(chip("", t.all), chip("importer", t.kinds.importer), chip("producer", t.kinds.producer));
  const shown = state.data.suppliers.filter((s) => !state.kind || s.kind === state.kind)
    .sort((a, b) => a.name[state.lang].localeCompare(b.name[state.lang], state.lang));
  document.getElementById("count").textContent = t.count(shown.length);
  document.getElementById("list").replaceChildren(...shown.map(card));
  document.getElementById("checked").textContent = t.checked(state.data.checked);
}

async function main() {
  setupLang(state, render);
  try {
    const res = await fetch("data/suppliers.json");
    if (!res.ok) throw new Error(res.status);
    state.data = await res.json();
  } catch {
    document.getElementById("error").hidden = false;
    return;
  }
  render();
}

main();

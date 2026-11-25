import { applyText, count, el, getJson, initialLang, type Lang, setupLang } from "./common.ts";
import { normalize, words } from "./search.ts";

interface Supplier {
  name: { en: string; hy: string };
  kind: "importer" | "producer";
  sells: { en: string; hy: string };
  brands?: string[];
  site: string;
  contact: string | null;
  phones: string[];
  emails: string[];
}
interface Data { checked: string; suppliers: Supplier[] }

const TEXT = {
  hy: {
    back: "← Գների որոնում", other: "EN", title: "Մատակարարներ",
    lead: "Ներմուծողներ և արտադրողներ, որոնք գները կայքում չեն հրապարակում։ Մեծածախ գնացուցակի համար դիմեք նրանց անմիջապես։",
    search: "Որոնել մատակարար", placeholder: "Անուն, ապրանք կամ ապրանքանիշ…",
    all: "Բոլորը", kinds: { importer: "Ներմուծողներ", producer: "Արտադրողներ" }, kind: { importer: "ներմուծող", producer: "արտադրող" },
    site: "Կայք", contact: "Կապի էջ", call: "Զանգել", write: "Գրել",
    found: (n: string) => `${n} մատակարար`, none: "Ոչինչ չգտնվեց։",
    checked: (d: string) => `Կոնտակտները ստուգվել են ընկերությունների կայքերում՝ ${d}`, error: "Տվյալները չհաջողվեց բեռնել։ Թարմացրեք էջը։",
  },
  en: {
    back: "← Price search", other: "ՀՅ", title: "Suppliers",
    lead: "Importers and producers that do not publish prices online. Contact them directly for a wholesale price list.",
    search: "Search suppliers", placeholder: "Name, product or brand…",
    all: "All", kinds: { importer: "Importers", producer: "Producers" }, kind: { importer: "importer", producer: "producer" },
    site: "Website", contact: "Contact page", call: "Call", write: "Email",
    found: (n: string) => `${n} suppliers`, none: "Nothing found.",
    checked: (d: string) => `Contacts checked on the companies' own websites: ${d}`, error: "Could not load the data. Please reload the page.",
  },
};
const state = { lang: initialLang() as Lang, data: null as Data | null, kind: "" as "" | Supplier["kind"], q: "" };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const haystack = (s: Supplier) => normalize([s.name.en, s.name.hy, s.sells.en, s.sells.hy, ...(s.brands ?? [])].join(" "));

function card(s: Supplier): HTMLLIElement {
  const t = TEXT[state.lang];
  const ext = (href: string, text: string) => el("a", { className: "action", href, target: "_blank", rel: "noopener" }, text);
  return el("li", { className: "supplier" },
    el("div", { className: "supplier-head" },
      el("h2", {}, s.name[state.lang]),
      el("span", { className: `seller k-${s.kind}` }, t.kind[s.kind])),
    el("p", { className: "sells" }, s.sells[state.lang]),
    s.brands?.length ? el("p", { className: "muted small" }, s.brands.join(" · ")) : null,
    el("div", { className: "actions" },
      ext(s.site, t.site),
      s.contact ? ext(s.contact, t.contact) : null,
      ...s.phones.map((p) => el("a", { className: "action", href: `tel:${p.replace(/\s+/gu, "")}`, attrs: { "aria-label": `${t.call} ${p}` } }, `☎ ${p}`)),
      ...s.emails.map((m) => el("a", { className: "action", href: `mailto:${m}`, attrs: { "aria-label": `${t.write} ${m}` } }, `✉ ${m}`))));
}

function renderList(): void {
  const t = TEXT[state.lang];
  const ws = words(state.q);
  const inQuery = state.data!.suppliers.filter((s) => ws.every((w) => haystack(s).includes(w)));
  const chip = (key: typeof state.kind, label: string) => {
    const on = key === state.kind;
    const n = inQuery.filter((s) => !key || s.kind === key).length;
    return el("button", { type: "button", className: on ? "chip on" : "chip", attrs: { "aria-pressed": String(on) },
      onclick: () => { state.kind = key; renderList(); } }, label, el("span", { className: "n" }, String(n)));
  };
  $("kinds").replaceChildren(chip("", t.all), chip("importer", t.kinds.importer), chip("producer", t.kinds.producer));
  const shown = inQuery.filter((s) => !state.kind || s.kind === state.kind)
    .sort((a, b) => a.name[state.lang].localeCompare(b.name[state.lang], state.lang));
  $("count").textContent = t.found(count(state.lang, shown.length));
  $("status").replaceChildren(...(shown.length ? [] : [el("p", {}, t.none)]));
  $("list").replaceChildren(...shown.map(card));
}

function render(): void {
  const t = TEXT[state.lang];
  applyText(state.lang, t);
  $("lang").textContent = t.other;
  $<HTMLInputElement>("q").placeholder = t.placeholder;
  if (!state.data) return;
  $("checked").textContent = t.checked(state.data.checked);
  renderList();
}

async function main(): Promise<void> {
  setupLang(state, render);
  $<HTMLInputElement>("q").addEventListener("input", (e) => { state.q = (e.target as HTMLInputElement).value; renderList(); });
  render();
  state.data = await getJson<Data>("data/suppliers.json");
  if (!state.data) {
    $("status").replaceChildren(el("p", { className: "error" }, TEXT[state.lang].error));
    return;
  }
  render();
}

void main();

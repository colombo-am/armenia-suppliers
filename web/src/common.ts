/** Small DOM and language helpers shared by the pages. */

export type Lang = "hy" | "en";

/** Language from ?lang=, then the saved choice, then Armenian. */
export function initialLang(): Lang {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "en" || q === "hy") return q;
  try {
    return localStorage.getItem("lang") === "en" ? "en" : "hy";
  } catch {
    return "hy";
  }
}

type Child = Node | string | null | undefined | false;

/** An element with properties (and `dataset`/`aria*` attributes via `attrs`) and children; falsy children are skipped. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> & { attrs?: Record<string, string> } = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const { attrs, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  for (const [k, v] of Object.entries(attrs ?? {})) node.setAttribute(k, v);
  node.append(...children.filter((c): c is Node | string => Boolean(c)));
  return node;
}

/** Whole drams, or two decimals below 10 ֏ so small per-piece prices don't show as 0. */
export const money = (lang: Lang, v: number): string =>
  new Intl.NumberFormat(lang === "hy" ? "hy-AM" : "en-GB", { maximumFractionDigits: v < 10 ? 2 : 0 }).format(v);

export const count = (lang: Lang, v: number): string => new Intl.NumberFormat(lang === "hy" ? "hy-AM" : "en-GB").format(v);

/** Remember the language and wire the switch button (`#lang`) to flip it and call `render`. */
export function setupLang(state: { lang: Lang }, render: () => void): void {
  document.getElementById("lang")!.addEventListener("click", () => {
    state.lang = state.lang === "hy" ? "en" : "hy";
    try {
      localStorage.setItem("lang", state.lang);
    } catch {
      // storage unavailable: the choice lasts for this page only
    }
    render();
  });
}

/** Fill every `[data-t]` element with its text from `text`, and set the page language. */
export function applyText(lang: Lang, text: Record<string, unknown>): void {
  document.documentElement.lang = lang;
  for (const node of document.querySelectorAll<HTMLElement>("[data-t]")) {
    const value = text[node.dataset.t!];
    if (typeof value === "string") node.textContent = value;
  }
}

/** `fn` called once input has paused for `ms`. */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number): (...args: A) => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

/** JSON from `url`, or null when it can't be loaded. */
export async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

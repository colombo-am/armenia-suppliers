/** Language from ?lang=, then the saved choice, then Armenian. */
export function initialLang() {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "en" || q === "hy") return q;
  try { return localStorage.getItem("lang") === "en" ? "en" : "hy"; } catch { return "hy"; }
}

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

/** Whole drams, or two decimals below 10 ֏ so small per-piece prices don't show as 0. */
export const money = (lang, v) => new Intl.NumberFormat(lang === "hy" ? "hy-AM" : "en-GB", { maximumFractionDigits: v < 10 ? 2 : 0 }).format(v);

/** Render once, and re-render with the other language (remembered) when the switch is pressed. */
export function setupLang(state, render) {
  render();
  document.getElementById("lang").addEventListener("click", () => {
    state.lang = state.lang === "hy" ? "en" : "hy";
    try { localStorage.setItem("lang", state.lang); } catch { /* storage unavailable */ }
    render();
  });
}

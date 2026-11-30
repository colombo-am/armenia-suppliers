import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as D from "./directory.ts";

const sup = (en: string, over: Partial<D.Supplier> = {}): D.Supplier => ({
  name: { en, hy: en }, kind: "producer", sells: { en: "", hy: "" }, site: `https://${en}.am`, contact: null, phones: [], emails: [], ...over,
});
const data: D.Data = {
  checked: "2026-11-30",
  suppliers: [
    sup("Zeta", { aisles: ["dairy"], sells: { en: "Dairy", hy: "Կաթնամթերք" } }),
    sup("Alpha", { aisles: ["dairy", "frozen"], retail: { public: true, shop: "https://alpha.am/shop" } }),
    sup("Gava", { kind: "importer", aisles: ["household"], brands: ["Frosch", "Ֆրոշ"] }),
  ],
};
const items = D.index(data);
const names = (q: Partial<D.Query>) => D.filter(items, { ...D.EMPTY, ...q }, "en").map((s) => s.name.en);

test("everyday words find the aisle's suppliers, in any language", () => {
  assert.deepEqual(names({ q: "cheese" }), ["Alpha", "Zeta"]);
  assert.deepEqual(names({ q: "պանիր" }), ["Alpha", "Zeta"]);
  assert.deepEqual(names({ q: "мороженое" }), ["Alpha"]);
  assert.deepEqual(names({ q: "«Frosch»" }), ["Gava"]);
  assert.deepEqual(names({ q: "nothing-like-this" }), []);
  assert.deepEqual(names({ q: "chee" }), ["Alpha", "Zeta"]);
  assert.deepEqual(names({ q: "eese" }), []);
});

test("households' sellers come first; filters combine", () => {
  assert.deepEqual(names({}), ["Alpha", "Gava", "Zeta"]);
  assert.deepEqual(names({ aisle: "dairy", pub: true }), ["Alpha"]);
  assert.deepEqual(names({ kind: "importer" }), ["Gava"]);
});

test("facet counts ignore their own filter", () => {
  const f = D.facets(items, { ...D.EMPTY, aisle: "dairy", pub: true });
  assert.deepEqual(f.aisles, { dairy: 1, frozen: 1 });
  assert.equal(f.pub, 1);
  assert.deepEqual(f.kinds, { importer: 0, producer: 1 });
  assert.equal(D.facets(items, { ...D.EMPTY, aisle: "dairy" }).pub, 1);
});

test("URL parameters round-trip and drop defaults and unknown values", () => {
  const q: D.Query = { q: " milk ", aisle: "dairy", kind: "producer", pub: true };
  assert.equal(D.toParams(q, "en").toString(), "q=milk&aisle=dairy&kind=producer&home=1&lang=en");
  assert.deepEqual(D.fromParams(D.toParams(q, "hy")), { ...q, q: "milk" });
  assert.deepEqual(D.fromParams(new URLSearchParams("aisle=toys&kind=shop")), D.EMPTY);
});

test("tel links keep digits and plus", () => {
  assert.equal(D.telHref("+374 (10) 73-12-62"), "tel:+37410731262");
  assert.equal(D.telHref("8014"), "tel:8014");
});

test("aisles match the registry's vocabulary", () => {
  const src = readFileSync(new URL("../../scraper/suppliers.ts", import.meta.url), "utf8");
  const keys = [.../AISLES = \[([^\]]+)\]/u.exec(src)![1]!.matchAll(/"([a-z-]+)"/gu)].map((m) => m[1]);
  assert.deepEqual(D.AISLES.map((a) => a.key).sort(), keys.sort());
});

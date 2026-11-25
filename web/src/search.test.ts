import assert from "node:assert/strict";
import { test } from "node:test";
import * as S from "./search.ts";

const data: S.Data = {
  fields: ["seller", "name", "price", "unit_price", "unit", "url", "category", "image"],
  sellers: {
    narim: { name: "Narim", kind: "importer", site: "", fetched_at: "", count: 2, image_base: "https://n.am/i/" },
    sas: { name: "SAS", kind: "supermarket-import", site: "", fetched_at: "", count: 1 },
  },
  products: [
    ["narim", "Սուրճ «Lavazza» 250գ", 3000, 12000, "kg", "u1", null, "1.jpg"],
    ["narim", "Frosch մաքրող միջոց 1լ", 1450, 1450, "l", "u2", "clean"],
    ["sas", "Սուրճ Jacobs 100գ", 900, 9000, "kg", "u3", "import"],
  ],
};
const all = S.load(data);
const q = (over: Partial<S.Query>): S.Query => ({ q: "", kind: "", seller: "", sort: "unit", ...over });

test("every word must match, cheapest per kg first", () => {
  assert.deepEqual(S.search(all, q({ q: "սուրճ" })).map((p) => p.url), ["u3", "u1"]);
  assert.deepEqual(S.search(all, q({ q: "սուրճ lavazza" })).map((p) => p.url), ["u1"]);
});

test("quotes and case don't matter; seller name and category are searchable", () => {
  assert.equal(S.search(all, q({ q: "«LAVAZZA»" })).length, 1);
  assert.equal(S.search(all, q({ q: "narim clean" })).length, 1);
});

test("a supermarket's own imports are filtered as supermarket", () => {
  assert.deepEqual(S.search(all, q({ kind: "supermarket" })).map((p) => p.seller), ["sas"]);
  assert.deepEqual(S.facets(all, "սուրճ"), { kinds: { importer: 1, supermarket: 1 }, sellers: { narim: 1, sas: 1 } });
});

test("highlight marks every occurrence, case-insensitively", () => {
  assert.deepEqual(S.highlight("Սուրճ Lavazza", "lavazza"), [["Սուրճ ", false], ["Lavazza", true]]);
  assert.deepEqual(S.highlight("ab", "x"), [["ab", false]]);
});

test("URL parameters round-trip and drop defaults", () => {
  const query = q({ q: "սուրճ", kind: "importer", sort: "price" });
  assert.equal(S.toParams(query, "hy").toString(), "q=%D5%BD%D5%B8%D6%82%D6%80%D5%B3&kind=importer&sort=price");
  assert.deepEqual(S.fromParams(S.toParams(query, "en")), query);
  assert.deepEqual(S.fromParams(new URLSearchParams("kind=bad&sort=bad")), q({}));
});

test("per-kg and per-litre prices sort before per-piece ones", () => {
  const rows = S.load({ ...data, products: [
    ["narim", "Սուրճի ֆիլտր 80 հատ", 1850, 23, "pcs", "f", null],
    ["narim", "Սուրճ 1կգ", 9000, 9000, "kg", "c", null],
    ["narim", "Սուրճ առանց չափի", 100, null, null, "n", null]] });
  assert.deepEqual(S.search(rows, q({ q: "սուրճ" })).map((p) => p.url), ["c", "f", "n"]);
});

test("image addresses are rebuilt from the seller's base", () => {
  assert.equal(all[0]!.image, "https://n.am/i/1.jpg");
  assert.equal(all[1]!.image, null);
});

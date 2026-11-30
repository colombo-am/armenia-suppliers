import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as E from "../eregister.ts";

const fixture = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8");

test("search by taxpayer number finds the company page", () => {
  assert.deepEqual(E.searchHits(fixture("ereg-search.html")), [{ path: "/hy/companies/37398345", name: "«ԴԻԼԻ» ՍՊԸ" }]);
  assert.deepEqual(E.searchHits("<main><h2>Որոնման արդյունքների քանակը՝ (0)</h2></main>"), []);
});

test("company page gives the official name, address and status (Dili, 2026-11-30)", () => {
  const html = fixture("ereg-company.html");
  assert.deepEqual(E.companyPage(html, "07904563", "u"), {
    taxId: "07904563", name: "«ԴԻԼԻ» ՍՊԸ", address: "Վ. ԱՆԱՆՅԱՆ Փ., 34/2, ՇԵՆՔ, ԴԻԼԻՋԱՆ, 3901, ՏԱՎՈՒՇ, ՀՀ", active: true, url: "u",
  });
  assert.equal(E.companyPage(html, "01234567", "u"), null);
  const stopped = html.replace(/Լուծարման գործընթացում[^<]*/u, "Գործունեությունը դադարեցված է");
  assert.equal(E.companyPage(stopped, "07904563", "u")?.active, false);
});

test("a malformed taxpayer number is refused before any request", async () => {
  await assert.rejects(E.lookup("0790"), /8 digits/u);
});

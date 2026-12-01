import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as P from "../spyur.ts";

const fixture = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8");

test("company page gives site, socials, phones, address and categories (Dili, 2026-11-30)", () => {
  const c = P.companyPage(fixture("spyur-company.html"));
  assert.equal(c.name, '"DILI" DAIRY FACTORY');
  assert.deepEqual(c.sites, ["https://dili.am/"]);
  assert.deepEqual(c.socials, ["https://www.facebook.com/dilidairy/", "https://www.instagram.com/dilidairy/"]);
  assert.deepEqual(c.phones, ["+37460505599", "+37460505544"]);
  assert.equal(c.address, "Armenia, 0079, Yerevan, Artem Mikoyan St., 10/1 Building");
  assert.deepEqual(c.categories[0], { id: "141", name: "Cheese (production) (selling)" });
});

test("category page lists its companies", () => {
  const g = P.categoryPage(fixture("spyur-category.html"));
  assert.equal(g.name, "Ice-Cream (production) (selling)");
  assert.equal(g.companies.length, 11);
  assert.deepEqual(g.companies[1], { id: "37523", slug: "pink-berry", name: '"PINK BERRY" Limited Liability Company (LLC)' });
});

test("category names map to aisles; shops and equipment do not", () => {
  assert.deepEqual(P.categoryAisles("Cheese (production) (selling)"), ["dairy"]);
  assert.deepEqual(P.categoryAisles("Ice-Cream (production) (selling)"), ["frozen"]);
  assert.deepEqual(P.categoryAisles("Detergents (import) (wholesale)"), ["household"]);
  assert.deepEqual(P.categoryAisles("Cheese (selling)"), []);
  assert.deepEqual(P.categoryAisles("Bakery Equipment (production)"), []);
});

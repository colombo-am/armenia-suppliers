import assert from "node:assert/strict";
import { test } from "node:test";
import * as C from "../collect.ts";
import * as fetch from "../fetch.ts";
import type { Item } from "../shops.ts";

test("a failing source is reported and duplicates are dropped", async () => {
  const item: Item = { source: "narim", id: "1", name: "A", price: 5.0, unit_price: [10.0, "kg"], url: "u", size: null, image: "https://n.am/img/1.jpg" };
  const r = await C.collect({
    fooddepot: async () => { throw new fetch.Unreadable("down"); },
    narim: async () => [item, { ...item }],
  });
  assert.equal(r.fooddepot!.error, "down");
  assert.deepEqual(r.fooddepot!.products, []);
  assert.equal(r.narim!.products.length, 1);
  const web = C.forWeb(r);
  assert.deepEqual(web.products, [["narim", "A", 5.0, 10.0, "kg", "u", null, ""]]);
  assert.equal(web.sellers.narim!.image_base, "https://n.am/img/1.jpg");
  assert.equal(web.sellers.narim!.count, 1);
  assert.equal(web.sellers.fooddepot!.count, 0);
});

test("Food Depot reads every page", async (t) => {
  const pages: string[] = [];
  t.mock.method(fetch.client, "request", async (url: string) => {
    pages.push(url);
    const page = Number(url.split("page=")[1]!.split("&")[0]);
    return JSON.stringify({ data: [{ id: page, name: `P${page}`, price: "10" }], meta: { last_page: 2 } });
  });
  assert.deepEqual((await C.foodDepot()).map((i) => i.id), ["1", "2"]);
  assert.equal(pages.length, 2);
});

test("Yerevan City reads every page of non-custom categories", async (t) => {
  const calls: [string, number | undefined, number | undefined][] = [];
  t.mock.method(fetch.client, "request", async (url: string, opts: fetch.RequestOptions = {}) => {
    const body = JSON.parse(String(opts.data));
    calls.push([url.split("/api/")[1]!, body.categoryId, body.page]);
    if (url.endsWith("GetParentCategories")) {
      return JSON.stringify({ success: true, data: { categories: [{ id: 9, isCustom: true }, { id: 22, isCustom: false }] } });
    }
    return JSON.stringify({ success: true, data: { pageCount: 2, list: [
      { id: body.page, name: `Կաթ ${body.page} 1լ`, price: 500.0, discountedPrice: 0 }] } });
  });
  const items = await C.yerevanCity();
  assert.deepEqual(items.map((i) => i.id), ["1", "2"]);
  assert.deepEqual(new Set(items.map((i) => i.source)), new Set(["yerevancity"]));
  assert.ok(!calls.some(([path, id]) => path === "Product/GetByCategory" && id === 9));
});

test("image addresses share their seller's common start", () => {
  assert.equal(C.commonPrefix(["https://a.am/p/1.png", "https://a.am/p/22.png"]), "https://a.am/p/");
  assert.equal(C.commonPrefix([]), "");
});

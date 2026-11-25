import assert from "node:assert/strict";
import { test } from "node:test";
import * as S from "../sources.ts";

const GC = `<div class="product-cart no-running-line btn-uplift" id="product_block_956">
 <a href="https://grandcandy.am/product/snowman-dragee-50g" class="img"><img class="lazyload" width="228" data-src="https://grandcandy.am/product_images/abc/size_250/snowman.webp" alt="x"></a>
 <a href="https://grandcandy.am/product/snowman-dragee-50g"><p class="font-16 bold product-cart-name mb-2"> Դրաժե կրեմային <br /> «Ձնեմարդ»<br />
 <span class="text-secondary font-weight-bold">50 գ</span> </p></a>
 <span class="price-number price-single">270</span> <span class="price-currency"> դրամ / հատ </span></div>
<div class="product-cart x"><a href="https://grandcandy.am/product/no-price"></a></div>`;

const NR = `<div class="product-item-info stock_block"><img class="product-image-photo"
 src="https://www.narim.am/media/catalog/product/3/2/x.jpg" loading="lazy"><a class="product-item-link" href="https://www.narim.am/am/makaron-tom-50.html"> Մակարոն Թոմադինի, 500գ </a>
<span id="product-price-2755" data-price-amount="750" data-price-type="finalPrice" class="price-wrapper "></span></div>
<div class="product-item-info"><a class="product-item-link" href="https://www.narim.am/am/makaron-tom-50.html"> Մակարոն Թոմադինի, 500գ </a>
<span data-price-amount="750" data-price-type="finalPrice"></span></div>`;

test("Grand Candy card keeps size and skips priceless", () => {
  const items = S.parseGrandCandy(GC, "Christmas");
  assert.equal(items.length, 1);
  assert.equal(items[0]!.name, "Դրաժե կրեմային «Ձնեմարդ» 50 գ");
  assert.equal(items[0]!.price, 270);
  assert.deepEqual(items[0]!.unit_price, [5400, "kg"]);
  assert.equal(items[0]!.id, "snowman-dragee-50g");
  assert.equal(items[0]!.category, "Christmas");
  assert.equal(items[0]!.image, "https://grandcandy.am/product_images/abc/size_250/snowman.webp");
});

test("Grand Candy categories from sitemap", () => {
  const sm = "<loc>https://grandcandy.am/product-category/wafers/</loc><loc>https://grandcandy.am/product-category/biscuits </loc><loc>https://grandcandy.am/shop/</loc>";
  assert.deepEqual(S.grandCandyCategories(sm), ["https://grandcandy.am/product-category/biscuits/", "https://grandcandy.am/product-category/wafers/"]);
});

test("Narim cards once per product", () => {
  const items = S.parseNarim(NR);
  assert.equal(items.length, 1);
  assert.equal(items[0]!.name, "Մակարոն Թոմադինի, 500գ");
  assert.equal(items[0]!.price, 750);
  assert.deepEqual(items[0]!.unit_price, [1500, "kg"]);
  assert.equal(items[0]!.image, "https://www.narim.am/media/catalog/product/3/2/x.jpg");
});

test("Narim categories skip products and queries, keep Armenian paths", () => {
  const home = '<a href="https://www.narim.am/am/foods2/pasta.html"><a href="https://www.narim.am/am/makaron-tom-50.html">'
    + '<a href="https://www.narim.am/am/foods2/pasta.html?p=2"><a href="https://www.narim.am/am/brands/բրիտա.html">';
  assert.deepEqual(S.narimCategories(home), ["https://www.narim.am/am/brands/բրիտա.html", "https://www.narim.am/am/foods2/pasta.html"]);
});

test("Food Depot page", () => {
  const [items, last] = S.parseFoodDepot({ data: [{ id: 130, name: "Լիկյոր 0․7 լ", price: "14500.0000", url_key: "x",
    base_image: { small_image_url: "https://api.fooddepot.am/cache/small/p.jpg", medium_image_url: "https://api.fooddepot.am/cache/medium/p.jpg" } },
    { id: 1, name: "Free", price: "0" }], meta: { last_page: 29 } });
  assert.equal(last, 29);
  assert.deepEqual(items.map((i) => i.id), ["130"]);
  assert.equal(items[0]!.url, "https://fooddepot.am/shop/products/x");
  assert.equal(items[0]!.image, "https://api.fooddepot.am/cache/medium/p.jpg");
});

test("Grand Candy further pages in order", () => {
  const page = '<a href="https://grandcandy.am/product-category/chocolates?page=3&category_id=1">'
    + '<a href="https://grandcandy.am/product-category/chocolates?page=2&amp;category_id=1">'
    + '<a href="https://grandcandy.am/eng/product-category/chocolates?page=">';
  assert.deepEqual(S.grandCandyPages(page, "https://grandcandy.am/product-category/chocolates/"), [
    "https://grandcandy.am/product-category/chocolates?page=2&category_id=1",
    "https://grandcandy.am/product-category/chocolates?page=3&category_id=1"]);
});

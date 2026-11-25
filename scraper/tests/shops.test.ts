import assert from "node:assert/strict";
import { test } from "node:test";
import * as S from "../shops.ts";

const SAS_CARD = '<a class="product__cover-link" href="/en/catalog/moloko/592290/"></a> <img class="v-image image product__image" src="/upload/Sh/x.webp" alt="x">'
  + '<div class="product__name hidden-sm">Milk &quot;Dili&quot; 750ml, richness: 3.2%</div>'
  + '<div class="price__new"> <span class="price__text">1\xa0090 <span class="price__currency">AMD</span></span>'
  + '</div> <span class="card__kg-price"> 1&nbsp;453 <span class="price__currency"> AMD/1l </span> </span>';

const ld = (product: object) => `<script type="application/ld+json">${JSON.stringify(product)}</script>`;

for (const [name, size] of [
  ['Milk "Dili" 750ml, richness: 3.2%', [0.75, "l"]],
  ["Կաթ «Մարիաննա» 1լ", [1.0, "l"]],
  ["Բաստուրմա Դվին «Բեկոն» կգ", null],
  ["Հնդկաձավար 900գ", [0.9, "kg"]],
  ["Rice 1.5 kg", [1.5, "kg"]],
  ["Eggs 10 pcs", [10.0, "pcs"]],
] as const) {
  test(`pack size of ${name}`, () => assert.deepEqual(S.packSize(name), size));
}

test("SAS section card", () => {
  const [item, ...rest] = S.parseSasSection(SAS_CARD.replace("1\xa0090", "1&nbsp;090"));
  assert.equal(rest.length, 0);
  assert.equal(item!.name, 'Milk "Dili" 750ml, richness: 3.2%');
  assert.equal(item!.price, 1090);
  assert.deepEqual(item!.unit_price, [1453, "l"]);
  assert.equal(item!.url, "https://www.sas.am/en/catalog/moloko/592290/");
  assert.equal(item!.barcode, null);
  assert.equal(item!.id, "592290");
  assert.equal(item!.image, "https://www.sas.am/upload/Sh/x.webp");
});

test("SAS card without the shop's unit price falls back to pack size", () => {
  const [item] = S.parseSasSection(SAS_CARD.split('<span class="card__kg-price">')[0]!);
  assert.deepEqual(item!.unit_price, [1453.33, "l"]);
});

test("Yerevan City product keeps barcode and drops description", () => {
  const page = ld({ "@type": "Organization" }) + ld({
    "@type": "Product", name: "Կաթ «Դիլի» 1լ", description: "long text", image: "x.png",
    sku: "4850001234567", offers: { "@type": "Offer", price: 889.956, priceCurrency: "AMD" } });
  assert.deepEqual(S.parseYerevanCityProduct(page, "https://yerevan-city.am/shop/product-details/13"), {
    shop: "yerevan-city", id: "13", name: "Կաթ «Դիլի» 1լ", price: 889.96,
    url: "https://yerevan-city.am/shop/product-details/13", barcode: "4850001234567",
    size: [1.0, "l"], unit_price: [889.96, "l"] });
});

for (const product of [
  { "@type": "Product", name: "X", sku: "1", offers: {} },
  { "@type": "Product", name: "X", offers: { price: 5, priceCurrency: "USD" } },
]) {
  test(`Yerevan City without usable price ${JSON.stringify(product.offers)}`, () =>
    assert.equal(S.parseYerevanCityProduct(ld(product), "u/1"), null));
}

test("Yerevan City internal code is not a barcode", () => {
  const page = ld({ "@type": "Product", name: "X", sku: "12345", offers: { price: 5, priceCurrency: "AMD" } });
  assert.equal(S.parseYerevanCityProduct(page, "u/1")!.barcode, null);
});

test("Yerevan City list uses discount and kg flag", () => {
  const items = S.parseYerevanCityList([
    { id: 1, name: "Պանիր «Լոռի» կգ", price: 4000.0, discountedPrice: 3600.0, isKilogram: true, categoryName: "Cheese", photo: "https://media.yerevan-city.am/1.png" },
    { id: 2, name: "Կաթ «Դիլի» 900մլ", price: 900.0, discountedPrice: 0, isKilogram: false },
    { id: 3, name: "", price: 5.0 }, { id: 4, name: "X", price: 0 }]);
  assert.deepEqual(items.map((i) => i.id), ["1", "2"]);
  assert.equal(items[0]!.price, 3600);
  assert.equal(items[0]!.regular_price, 4000);
  assert.deepEqual(items[0]!.unit_price, [3600, "kg"]);
  assert.deepEqual(items[1]!.unit_price, [1000, "l"]);
  assert.equal(items[1]!.url, "https://yerevan-city.am/shop/product-details/2");
  assert.equal(items[0]!.image, "https://media.yerevan-city.am/1.png");
  assert.equal(items[1]!.image, null);
});

test("pack size ignores weight tolerance and reads Armenian pieces", () => {
  assert.deepEqual(S.packSize("Հաց «Աշորա» Բորոդինսկի 500±10գր"), [0.5, "kg"]);
  assert.deepEqual(S.packSize('Bread "Hrazdan" 430g±10g'), [0.43, "kg"]);
  assert.equal(S.packSize("Հաց «Արմել» թեփով 300±3%"), null);
  assert.deepEqual(S.packSize("Հավկիթ «Արզնի» #0-1 10հտ"), [10, "pcs"]);
});

test("pack size reads the Armenian full stop as decimal point", () => {
  assert.deepEqual(S.packSize("Լիկյոր “Noces Royales” 0․7 լ"), [0.7, "l"]);
});

test("a unit glued to an Armenian word is not a size", () => {
  assert.equal(S.packSize("Սուրճ 3գինի"), null);
});

test("round matches Python: exact ties go to the even digit", () => {
  for (const [x, d, want] of [[748.125, 2, 748.12], [8828.125, 2, 8828.12], [0.625, 2, 0.62], [0.375, 2, 0.38], [2.5, 0, 2], [3.5, 0, 4],
    [-0.625, 2, -0.62], [889.956, 2, 889.96], [1453.3333, 2, 1453.33], [0.1 + 0.2, 2, 0.3]] as const) {
    assert.equal(S.round(x, d), want, `${x}`);
  }
});

test("SAS lazy card takes its image from the picture sources", () => {
  const lazy = SAS_CARD.replace('<img class="v-image image product__image" src="/upload/Sh/x.webp" alt="x">',
    '<v-picture addclass="product__image" loading="lazy" :sources="{&quot;small&quot;:&quot;\\/upload\\/Sh\\/y.webp&quot;,&quot;big&quot;:&quot;z&quot;}">');
  assert.equal(S.parseSasSection(lazy)[0]!.image, "https://www.sas.am/upload/Sh/y.webp");
});

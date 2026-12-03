import assert from "node:assert/strict";
import { test } from "node:test";
import * as seo from "../seo.ts";
import type { Registry, Supplier } from "../suppliers.ts";

const SITE = "https://example.org/sup/";
const sup = (o: Partial<Supplier>): Supplier => ({
  name: { en: "Dili", hy: "Դիլի" }, kind: "producer", sells: { en: "Dairy", hy: "Կաթնամթերք" }, aisles: ["dairy"],
  site: "https://dili.am", contact: null, phones: ["+374 10 000000"], emails: ["info@dili.am"], ...o,
});
const REG: Registry = {
  checked: "2026-11-25",
  suppliers: [
    sup({ retail: { public: true, shop: "https://dili.am/shop" } }),
    sup({ name: { en: `Evil </script><img src=x onerror=alert(1)>`, hy: "Չար" }, site: "javascript:alert(1)", sells: { en: "<b>x</b>", hy: "x" } }),
  ],
};

test("esc and jsonLd keep scraped text from breaking out", () => {
  assert.equal(seo.esc(`<a href="x">'&`), "&#60;a href=&#34;x&#34;&#62;&#39;&#38;");
  const out = seo.jsonLd({ n: "</script>" });
  assert.ok(!out.includes("</script>"));
  assert.deepEqual(JSON.parse(out), { n: "</script>" });
});

test("siteUrl normalises the trailing slash and rejects other schemes", () => {
  assert.equal(seo.siteUrl(undefined), seo.DEFAULT_SITE_URL);
  assert.equal(seo.siteUrl("https://example.org/sup//"), SITE);
  assert.throws(() => seo.siteUrl("ftp://example.org/"));
});

test("headTags give canonical and hreflang pairs, Dataset on the search, ItemList on the suppliers page", () => {
  const search = seo.headTags("index.html", REG, 10, SITE, "d");
  assert.match(search, /<link rel="canonical" href="https:\/\/example.org\/sup\/">/);
  assert.match(search, /hreflang="en" href="https:\/\/example.org\/sup\/\?lang=en"/);
  assert.match(search, /"@type":"Dataset"/);
  const list = seo.headTags("suppliers.html", REG, 10, SITE, "d");
  assert.match(list, /<link rel="canonical" href="https:\/\/example.org\/sup\/suppliers.html">/);
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*)<\/script>/.exec(list)![1]!);
  assert.equal(ld[1].numberOfItems, 2);
  assert.equal(ld[1].itemListElement[0].item.alternateName, "Դիլի");
  assert.equal(ld[1].itemListElement[1].item.url, undefined, "non-http sites are dropped");
});

test("noscriptSummary lists every supplier, escaped, and links only http sites", () => {
  const html = seo.noscriptSummary("suppliers.html", REG, 10);
  assert.match(html, /<a href="https:\/\/dili.am\/" rel="noopener">Dili<\/a> <span lang="hy">Դիլի<\/span> \(producer\): Dairy · sells to households/);
  assert.ok(!html.includes("<img") && !html.includes("<b>") && !html.includes("javascript:"));
  assert.match(seo.noscriptSummary("index.html", REG, 10), /Search 10 prices/);
});

test("injectSeo places head tags and body text, and fails on a page without them", () => {
  const out = seo.injectSeo(`<head><meta name="description" content="hi"></head><body>x</body>`, "<m>", "<p>s</p>");
  assert.equal(out, `<head><meta name="description" content="hi"><m>\n</head><body>\n<p>s</p>x</body>`);
  assert.equal(seo.metaDescription(out), "hi");
  assert.throws(() => seo.injectSeo("<p>x</p>", "", ""));
});

test("sitemap, llms files and the IndexNow body", () => {
  const xml = seo.sitemap(REG, SITE);
  assert.deepEqual(seo.sitemapUrls(xml), [SITE, `${SITE}suppliers.html`]);
  assert.match(xml, /<lastmod>2026-11-25<\/lastmod>/);
  assert.match(seo.llmsTxt(REG, 10, SITE), /^# Armenian suppliers\n\n> .*2 suppliers/);
  const full = seo.llmsFullTxt(REG);
  assert.match(full, /- \[Dili\]\(https:\/\/dili.am\/\) \(Դիլի\): Dairy — producer; aisles: dairy; phone: \+374 10 000000; email: info@dili.am; sells to households \(https:\/\/dili.am\/shop\)/);
  assert.ok(!full.includes("javascript:"));
  const body = seo.indexNowBody(xml, SITE);
  assert.equal(body.keyLocation, `${SITE}${seo.INDEXNOW_KEY}.txt`);
  assert.equal(body.urlList.length, 2);
  assert.throws(() => seo.indexNowBody(xml, "https://other.org/"));
});

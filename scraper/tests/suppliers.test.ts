import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as S from "../suppliers.ts";

const entry = (over: Record<string, unknown> = {}) => ({
  name: { en: "Marianna", hy: "Մարիաննա" }, kind: "producer", sells: { en: "Dairy", hy: "Կաթնամթերք" },
  aisles: ["dairy"], site: "https://mariannadairy.com", contact: null, phones: ["+374 10 73 12 62"], emails: [], ...over,
});
const reg = (...suppliers: unknown[]) => ({ checked: "2026-11-30", suppliers });

test("valid entry has no problems", () => {
  assert.deepEqual(S.supplierProblems(entry()), []);
  assert.deepEqual(S.supplierProblems(entry({ retail: { public: true, shop: "https://shop.am/", note: { en: "delivery in Yerevan", hy: "առաքում Երևանում" } } })), []);
  assert.deepEqual(S.supplierProblems(entry({ retail: { public: true, note: "delivery" } })), ["retail.note needs non-empty en and hy"]);
});

test("entry problems are named", () => {
  const p = S.supplierProblems(entry({ kind: "shop", site: "mariannadairy.com", aisles: ["dairy", "toys"], emails: ["x"], retail: { shop: "x" } }));
  assert.deepEqual(p, [
    "kind must be importer or producer", "site must be an http(s) URL", "emails must be addresses",
    `aisles must be a non-empty list from: ${S.AISLES.join(", ")}`, "retail.public must be true or false",
  ]);
  assert.deepEqual(S.supplierProblems(entry({ name: { en: "X" } })), ["name needs non-empty en and hy"]);
});

test("registry flags duplicate hosts and names", () => {
  const p = S.registryProblems(reg(entry(), entry({ site: "https://www.mariannadairy.com/hy", name: { en: "Other", hy: "Այլ" } }), entry({ site: "https://m2.am", name: { en: "marianna", hy: "Մ" } })));
  assert.deepEqual(p, ["#1 Other: same host mariannadairy.com as #0", "#2 marianna: same name marianna as #0"]);
  assert.deepEqual(S.registryProblems({ suppliers: [] }), ["registry needs checked (YYYY-MM-DD) and a suppliers list"]);
});

test("the committed registry is valid", () => {
  assert.deepEqual(S.registryProblems(JSON.parse(readFileSync(new URL("../../web/data/suppliers.json", import.meta.url), "utf8"))), []);
});

test("findByHost ignores www and paths", () => {
  const r = reg(entry()) as S.Registry;
  assert.equal(S.findByHost(r, "http://www.mariannadairy.com/contacts")?.name.en, "Marianna");
  assert.equal(S.findByHost(r, "https://other.am"), undefined);
  assert.equal(S.findByHost(r, "not a url"), undefined);
});

test("aisle gaps count suppliers and public sellers", () => {
  const g = S.aisleGaps(reg(entry({ retail: { public: true } }), entry({ aisles: undefined, name: { en: "Untagged", hy: "Ա" } })) as S.Registry);
  assert.deepEqual(g.aisles.dairy, { suppliers: 1, public: 1 });
  assert.deepEqual(g.aisles.pet, { suppliers: 0, public: 0 });
  assert.deepEqual(g.untagged, ["Untagged"]);
});

test("robots rules: named group, longest match, allow wins ties, wildcards", () => {
  const txt = "User-agent: *\nDisallow: /\n\nUser-agent: colombo-am-research\nUser-agent: other\nDisallow: /catalog/\nAllow: /catalog/public\nDisallow: /*?\nDisallow: /*.pdf$\n";
  const ok = (p: string) => S.robotsAllows(txt, "colombo-am-research", p);
  assert.equal(ok("/"), true);
  assert.equal(ok("/catalog/x"), false);
  assert.equal(ok("/catalog/public/x"), true);
  assert.equal(ok("/page?p=2"), false);
  assert.equal(ok("/a.pdf"), false);
  assert.equal(ok("/a.pdf.html"), true);
  assert.equal(S.robotsAllows(txt, "SomeBot", "/"), false);
  assert.equal(S.robotsAllows("User-agent: *\nDisallow:\n", "x", "/any"), true);
  assert.equal(S.robotsAllows("", "x", "/any"), true);
  assert.equal(S.robotsAllows("User-agent: *\nAllow: /p\nDisallow: /p\n", "x", "/p"), true);
});

test("a site that shuts out ClaudeBot is not used (karg.am, 2026-11-30)", () => {
  const karg = "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /search?\n\nUser-agent: AhrefsBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /\n";
  assert.equal(S.robotsAllows(karg, "colombo-am-research", "/company/1"), true);
  assert.equal(S.allowedForUs(karg, "/company/1"), false);
  assert.equal(S.allowedForUs("User-agent: *\nDisallow: /search?\n", "/company/1"), true);
  assert.equal(S.allowedForUs("User-agent: *\nDisallow: /search?\n", "/search?q=x"), false);
});

test("robots sitemaps", () => {
  assert.deepEqual(S.robotsSitemaps("User-agent: *\nSitemap: https://x.am/sitemap.xml\nsitemap:https://x.am/s2.xml"), ["https://x.am/sitemap.xml", "https://x.am/s2.xml"]);
});

test("page signals find contacts and shop links on the same site", () => {
  const html = `<a href="tel:+374 (10) 52-21-30">call</a><a href="mailto:Info@X.am?subject=hi">mail</a>
    <link href="/plugins/contact-form/styles.css?ver=5" rel="stylesheet"><a href="/hy/contacts">Կապ</a><a href="https://www.x.am/cart">cart</a><a href="https://facebook.com/contact">fb</a>
    <a href="/%D5%AF%D5%A1%D5%BA">կապ</a><a href="/sale?off=50%">sale</a><script>var p = "+37499000000";</script>
    <p>Phone: +374 99 12 34 56, sales@x.am, logo@2x.png</p><span>1 200 ֏</span><span>950 դր.</span>`;
  const s = S.pageSignals(html, "https://x.am/");
  assert.deepEqual(s.phones, ["+37410522130", "+37499123456"]);
  assert.deepEqual(s.emails, ["info@x.am", "sales@x.am"]);
  assert.deepEqual(s.contactLinks, ["https://x.am/hy/contacts", "https://x.am/%D5%AF%D5%A1%D5%BA"]);
  assert.deepEqual(s.shopLinks, ["https://www.x.am/cart"]);
  assert.equal(s.prices, 2);
});

test("brand leads count quoted brands and mark known suppliers", () => {
  const products = [
    { name: "Կաթ «Մարիաննա» 1լ", category: "Milk" },
    { name: "Թան «Մարիաննա» 0.5լ", category: "Matsun" },
    { name: "Մածուն «Մարիաննա»", category: "Milk" },
    { name: "Շամպուն \"Նիվեա\" 250մլ", category: "Shampoo" },
    { name: "Կրեմ \"Նիվեա\"", category: null },
    { name: "Ջուր «0.5»", category: "Water" },
  ];
  const leads = S.brandLeads(products, reg(entry()) as S.Registry, 2);
  assert.deepEqual(leads, [
    { brand: "Մարիաննա", products: 3, categories: ["Milk", "Matsun"], known: true },
    { brand: "Նիվեա", products: 2, categories: ["Shampoo"], known: false },
  ]);
  const importer = entry({ name: { en: "Importer", hy: "Ներմուծող" }, site: "https://imp.am", brands: ["Nivea", "Նիվեա"] });
  assert.equal(S.brandLeads(products, reg(importer) as S.Registry, 2).find((l) => l.brand === "Նիվեա")?.known, true);
});

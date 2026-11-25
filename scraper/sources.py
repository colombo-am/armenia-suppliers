"""Parsers for importers and producers that publish prices (see SOURCES.md).

Every parser returns items of one shape, so all sources can be searched together:
``{"source", "id", "name", "price", "url", "size", "unit_price"}`` plus ``"category"`` when known.

- Food Depot (fooddepot.am, importer): its shop's public product service ``api.fooddepot.am/api/products``.
- Grand Candy (grandcandy.am, producer): product cards on its category pages (name, pack size, price).
- Narim (narim.am, importer): product cards on its category and brand pages (first page only;
  robots.txt disallows query-string URLs, which its paging uses).
"""
from __future__ import annotations

import html
import json
import re

from shops import _number, pack_size, unit_price

FOOD_DEPOT = "https://fooddepot.am"
GRAND_CANDY = "https://grandcandy.am"
NARIM = "https://www.narim.am"
_GC_CARD = '<div class="product-cart '
_GC_LINK = re.compile(r'<a href="(https://grandcandy\.am/product/[^"]+)"')
_GC_NAME = re.compile(r'product-cart-name[^>]*>(.*?)</p>', re.S)
_GC_PRICE = re.compile(r'price-number price-single">\s*([\d\s,.]+)\s*<')
_NR_CARD = 'product-item-info'
_NR_LINK = re.compile(r'class="product-item-link"\s+href="([^"]+)">\s*(.*?)\s*</a>', re.S)
_NR_PRICE = re.compile(r'data-price-amount="([\d.]+)"\s+data-price-type="finalPrice"')
_NR_CATEGORY = re.compile(r'href="(https://www\.narim\.am/am/[\w-]+(?:/[\w-]+)+\.html)"')


def _item(source: str, pid: str, name: str, price: float, url: str, category: str | None = None) -> dict:
    size = pack_size(name)
    return {"source": source, "id": pid, "name": name, "price": round(price, 2), "url": url,
            "category": category, "size": size, "unit_price": unit_price(price, size)}


def parse_food_depot(doc: dict) -> tuple[list[dict], int]:
    """Products on one ``api/products`` page and the number of the last page."""
    out = []
    for raw in doc.get("data") or []:
        name, price = (raw.get("name") or "").strip(), raw.get("special_price") or raw.get("price")
        if not name or not price or float(price) <= 0:
            continue
        url = f"{FOOD_DEPOT}/shop/products/{raw['url_key']}" if raw.get("url_key") else FOOD_DEPOT
        out.append(_item("fooddepot", str(raw["id"]), name, float(price), url))
    return out, int((doc.get("meta") or {}).get("last_page") or 0)


def parse_grand_candy(page: str, category: str | None = None) -> list[dict]:
    """Product cards on one Grand Candy listing page; the pack size printed under the name is kept in it."""
    out = []
    for card in page.split(_GC_CARD)[1:]:
        link, name, price = _GC_LINK.search(card), _GC_NAME.search(card), _GC_PRICE.search(card)
        if not (link and name and price):
            continue
        text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", name.group(1)))).strip()
        url = link.group(1).rstrip("/")
        out.append(_item("grandcandy", url.rsplit("/", 1)[-1], text, _number(price.group(1)), url, category))
    return out


def grand_candy_pages(page: str, url: str) -> list[str]:
    """Further pages of one Grand Candy category (``?page=N&category_id=..`` links), in page order."""
    base = url.rstrip("/")
    found = set(re.findall(re.escape(base) + r'\?page=(\d+)&(?:amp;)?category_id=(\d+)', page))
    return [f"{base}?page={n}&category_id={c}" for n, c in sorted(found, key=lambda x: int(x[0])) if n != "1"]


def grand_candy_categories(sitemap: str) -> list[str]:
    """Category page addresses listed in Grand Candy's sitemap."""
    found = re.findall(r"<loc>\s*(https://grandcandy\.am/product-category/[^<\s]+?)\s*</loc>", sitemap)
    return sorted({u.rstrip("/") + "/" for u in found})


def parse_narim(page: str, category: str | None = None) -> list[dict]:
    """Product cards on one Narim listing page (each card appears once per id)."""
    out, seen = [], set()
    for card in page.split(_NR_CARD)[1:]:
        link, price = _NR_LINK.search(card), _NR_PRICE.search(card)
        if not (link and price) or link.group(1) in seen:
            continue
        seen.add(link.group(1))
        name = re.sub(r"\s+", " ", html.unescape(link.group(2))).strip()
        out.append(_item("narim", link.group(1).rsplit("/", 1)[-1].removesuffix(".html"), name,
                         float(price.group(1)), link.group(1), category))
    return out


def narim_categories(home: str) -> list[str]:
    """Category and brand listing addresses linked from Narim's home page (no query strings)."""
    return sorted(set(_NR_CATEGORY.findall(home)))

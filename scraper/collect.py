"""Collect prices from importers and producers (and supermarkets' own imports) into one product list.

Sources (see SOURCES.md):
- Food Depot (importer): every product, through its shop's product service, 100 per page.
- Grand Candy (producer): product cards on every page of each category listed in its sitemap.
- Narim (importer): the first page of every category and brand page linked from its home page.
- SAS (supermarket, own imports and own brands only): the first page of its import and SAS-brand
  catalogue sections (robots.txt disallows paging).
- Yerevan City (supermarket): every product of every top-level category, through its catalogue
  service (200 per page).

Writes ``data/products.json`` (by source, with ``fetched_at``) and ``web/data/products.json``, the
flat list the search page loads. A source that fails keeps an ``error`` entry instead of products.

CLI:
    python3 collect.py
"""
from __future__ import annotations

import datetime as dt
import json
import sys
import urllib.error
from pathlib import Path
from typing import Callable

import fetch
import shops
import sources

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "products.json"
WEB_OUT = ROOT / "web" / "data" / "products.json"
FOOD_DEPOT_API = "https://api.fooddepot.am/api/products"
YC_API = "https://apishopv2.yerevan-city.am/api"
YC_PAGE_SIZE = 200
# SAS import sections and SAS own-brand sections (from its sitemap-custom-catalog-sections.xml)
SAS_SECTIONS = ["import", "importnoe", "importnoe_pivo", "importnyy_syr", "importnyy_konyak_brendi", "import_morozenoe",
                "importseafood", "import_vino", "fruitsimport", "exclusiveassorti", "markal", "sas_home", "sas_sweet",
                "sas_product", "SASProduct", "sasprodd", "sasproductmeatseafood", "meatsas", "fishsasprod"]
SELLERS = {
    "fooddepot": {"name": "Food Depot", "kind": "importer", "site": "https://fooddepot.am"},
    "grandcandy": {"name": "Grand Candy", "kind": "producer", "site": "https://grandcandy.am"},
    "narim": {"name": "Narim", "kind": "importer", "site": "https://www.narim.am"},
    "sas": {"name": "SAS", "kind": "supermarket-import", "site": "https://www.sas.am"},
    "yerevancity": {"name": "Yerevan City", "kind": "supermarket", "site": "https://yerevan-city.am"},
}
fetch.INTERVALS["api.fooddepot.am"] = 0.5
fetch.INTERVALS["apishopv2.yerevan-city.am"] = 0.5


def _get_or_empty(url: str) -> str:
    """Page text, or "" when the page is gone (404)."""
    try:
        return fetch.request(url)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return ""
        raise


def food_depot() -> list[dict]:
    """Every Food Depot product with a price."""
    out, page, last = [], 1, 1
    while page <= last:
        items, last = sources.parse_food_depot(json.loads(fetch.request(f"{FOOD_DEPOT_API}?limit=100&page={page}&locale=hy")))
        out.extend(items)
        page += 1
    return out


def grand_candy() -> list[dict]:
    """Products on every Grand Candy category page."""
    out = []
    for url in sources.grand_candy_categories(fetch.request(f"{sources.GRAND_CANDY}/sitemap.xml")):
        category, first = url.rstrip("/").rsplit("/", 1)[-1], _get_or_empty(url)
        for page in [first, *map(_get_or_empty, sources.grand_candy_pages(first, url))]:
            out.extend(sources.parse_grand_candy(page, category))
    return out


def narim() -> list[dict]:
    """Products on the first page of every Narim category and brand page."""
    urls = sources.narim_categories(fetch.request(f"{sources.NARIM}/am/"))
    prefix = f"{sources.NARIM}/am/"
    return [i for url in urls for i in sources.parse_narim(_get_or_empty(url), url.removeprefix(prefix).removesuffix(".html"))]


def sas() -> list[dict]:
    """Products on the first page of SAS's import and own-brand sections."""
    return [{**item, "source": "sas", "category": slug} for slug in SAS_SECTIONS
            for item in shops.parse_sas_section(_get_or_empty(f"{shops.SAS}/en/catalog/{slug}/"))]


def _yc_post(path: str, body: dict) -> dict:
    """``data`` of one Yerevan City catalogue-service answer; raises Unreadable unless it succeeded."""
    doc = json.loads(fetch.request(f"{YC_API}/{path}", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"}))
    if not doc.get("success"):
        raise fetch.Unreadable(f"Yerevan City {path}")
    return doc["data"]


def yerevan_city() -> list[dict]:
    """Every product of every Yerevan City top-level category (custom, seasonal collections skipped)."""
    out = []
    for category in _yc_post("Category/GetParentCategories", {})["categories"]:
        if category.get("isCustom"):
            continue
        page, pages = 1, 1
        while page <= pages:
            data = _yc_post("Product/GetByCategory", {"categoryId": category["id"], "count": YC_PAGE_SIZE, "page": page})
            pages = data.get("pageCount") or 0
            out.extend({**i, "source": "yerevancity"} for i in shops.parse_yerevan_city_list(data.get("list") or []))
            page += 1
    return out


READERS: dict[str, Callable[[], list[dict]]] = {"fooddepot": food_depot, "grandcandy": grand_candy, "narim": narim, "sas": sas,
                                                 "yerevancity": yerevan_city}


def _now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def collect() -> dict:
    """Read every source; one product per source id, sorted by name."""
    result = {}
    for key, read in READERS.items():
        started = _now()
        try:
            items = list({i["id"]: i for i in read()}.values())
            result[key] = {"fetched_at": started, "products": sorted(items, key=lambda i: i["name"])}
        except (fetch.Unreadable, urllib.error.HTTPError, json.JSONDecodeError, KeyError, ValueError) as e:
            result[key] = {"fetched_at": started, "error": str(e), "products": []}
    return result


def for_web(result: dict) -> dict:
    """The search page's data: sellers and one flat, compact product list."""
    rows = [[key, p["name"], p["price"], *(p["unit_price"] or (None, None)), p["url"], p.get("category")]
            for key, r in result.items() for p in r["products"]]
    sellers = {k: {**v, "fetched_at": result[k]["fetched_at"], "count": len(result[k]["products"])}
               for k, v in SELLERS.items() if k in result}
    return {"fields": ["seller", "name", "price", "unit_price", "unit", "url", "category"], "sellers": sellers, "products": rows}


def main() -> int:
    result = collect()
    fetch.write_json(OUT, result, indent=1)
    fetch.write_json(WEB_OUT, for_web(result), separators=(",", ":"))
    for key, r in result.items():
        print(f"{key}: {len(r['products'])} products" + (f" (error: {r['error']})" if "error" in r else ""))
    return 0 if all("error" not in r for r in result.values()) else 1


if __name__ == "__main__":
    sys.exit(main())

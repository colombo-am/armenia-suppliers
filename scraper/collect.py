"""Collect current prices of staple goods from the shops in SOURCES.md into ``data/prices.json``.

- Yerevan City: every product in the staple categories, read through the shop's catalogue service
  at up to two requests a second (backing off on 429 / 5xx).
- SAS: the first page of each staple catalogue section (its robots.txt disallows paging).

Each product keeps its source link; ``fetched_at`` records when each shop was read.

CLI:
    python3 collect.py
"""
from __future__ import annotations

import datetime as dt
import json
import sys
import urllib.error
from pathlib import Path

import fetch
import shops

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "prices.json"
YC_API = "https://apishopv2.yerevan-city.am/api/Product/GetByCategory"
YC_PAGE_SIZE = 200
# Yerevan City top-level categories: dairy, bakery, poultry and eggs, butchery, fruit and vegetables,
# grocery, canned food, hot drinks, non-alcoholic drinks
YC_CATEGORIES = [22, 1923, 7, 1927, 1926, 26, 25, 38, 39]
SAS_SECTIONS = ["moloko", "kefir", "smetana", "armyanskiy_syr", "slivochnoe_maslo", "rastitelnoe", "khleb", "muka",
                "grechka", "ris", "sakhar", "makaronyy", "kuritsa", "svezhee_myaso", "ovoshchi", "frukty", "kofe"]
fetch.INTERVALS["apishopv2.yerevan-city.am"] = 0.5


def yerevan_city_category(category: int) -> list[dict]:
    """Every product of one Yerevan City category, page by page; raises Unreadable on a bad answer."""
    out, page, pages = [], 1, 1
    while page <= pages:
        body = json.dumps({"categoryId": category, "count": YC_PAGE_SIZE, "page": page}).encode()
        doc = json.loads(fetch.request(YC_API, data=body, headers={"Content-Type": "application/json"}))
        if not doc.get("success"):
            raise fetch.Unreadable(f"Yerevan City category {category} page {page}")
        pages = doc["data"].get("pageCount") or 0
        out.extend(shops.parse_yerevan_city_list(doc["data"].get("list") or []))
        page += 1
    return out


def sas_section(slug: str) -> list[dict]:
    """Products on the first page of one SAS catalogue section (empty when the section is gone)."""
    try:
        return shops.parse_sas_section(fetch.request(f"{shops.SAS}/en/catalog/{slug}/"))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return []
        raise


def _now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def _dedupe(items: list[dict]) -> list[dict]:
    """One entry per shop product id (a product listed in two sections is kept once)."""
    return list({(i["shop"], i["id"]): i for i in items}.values())


def collect() -> dict:
    """Read every source; a shop that fails keeps an ``error`` entry instead of products."""
    result = {}
    for shop, read, keys in (("yerevan-city", yerevan_city_category, YC_CATEGORIES), ("sas", sas_section, SAS_SECTIONS)):
        started = _now()
        try:
            items = _dedupe([i for k in keys for i in read(k)])
            result[shop] = {"fetched_at": started, "products": sorted(items, key=lambda i: i["name"])}
        except (fetch.Unreadable, urllib.error.HTTPError, json.JSONDecodeError) as e:
            result[shop] = {"fetched_at": started, "error": str(e), "products": []}
    return result


def main() -> int:
    result = collect()
    fetch.write_json(OUT, result, indent=1)
    for shop, r in result.items():
        print(f"{shop}: {len(r['products'])} products" + (f" (error: {r['error']})" if "error" in r else ""))
    return 0 if all("error" not in r for r in result.values()) else 1


if __name__ == "__main__":
    sys.exit(main())

"""Staple basket: for each item, the cheapest similar products per kg / l in each shop.

Items are matched by name patterns per shop (Yerevan City names are Armenian, SAS names English).
Matches are similar products, not the same product: each one keeps its name and shop link so a
reader can judge the match. Only products whose unit price is in one of the item's units count.

CLI:
    python3 basket.py      # reads data/prices.json, writes web/data/basket.json
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import fetch

ROOT = Path(__file__).resolve().parents[1]
PRICES = ROOT / "data" / "prices.json"
OUT = ROOT / "web" / "data" / "basket.json"
TOP = 3
SHOPS = ("yerevan-city", "sas")

# id, Armenian label, English label, units counted as equal, {shop: (include, exclude)}
BASKET = [
    ("milk", "Կաթ 3.2%", "Milk 3.2%", ("l",),
     {"yerevan-city": (r"^Կաթ «.*3[.,]2%", r"չոր|ա/լ|լակտ"), "sas": (r'^Milk ".*3[.,]2%', r"lactose")}),
    ("kefir", "Կեֆիր", "Kefir", ("l", "kg"),
     {"yerevan-city": (r"^Կեֆիր", r"ա/լ|լակտ"), "sas": (r"^Kefir", r"lactose|rice")}),
    ("sour-cream", "Թթվասեր 18–20%", "Sour cream 18–20%", ("kg",),
     {"yerevan-city": (r"^Թթվասեր .*\b(18|20)%", r"ա/լ|լակտ"), "sas": (r"^Sour cream.*\b(18|20)%", r"lactose")}),
    ("butter", "Կարագ 82.5%", "Butter 82.5%", ("kg",),
     {"yerevan-city": (r"^Կարագ.*82[.,]5%", r"աղ"), "sas": (r'^Butter ".*82[.,]5%', r"salt")}),
    ("lori", "Լոռի պանիր", "Lori cheese", ("kg",),
     {"yerevan-city": (r"^Պանիր.*Լոռի", r"քերած|կտրատ"), "sas": (r"Lori", r"grated|sliced")}),
    ("matnakash", "Մատնաքաշ", "Matnakash bread", ("kg",),
     {"yerevan-city": (r"Մատնաքաշ", None), "sas": (r"Matnaqash|Matnakash", None)}),
    ("sugar", "Շաքարավազ", "White sugar", ("kg",),
     {"yerevan-city": (r"^Շաքարավազ", None), "sas": (r"^Sugar\b", None)}),
    ("rice", "Բրինձ (սպիտակ)", "Rice (white)", ("kg",),
     {"yerevan-city": (r"^Բրինձ", r"սև|կարմիր|շագանակ|վայրի|խառնուրդ|թուղթ|ամբողջական"),
      "sas": (r"^(Long[- ]grain|Round|White) rice", None)}),
    ("buckwheat", "Հնդկաձավար", "Buckwheat", ("kg",),
     {"yerevan-city": (r"^Հնդկաձավար", r"փաթիլ|ալյուր"), "sas": (r"^Buckwheat", r"flakes|flour")}),
    ("pasta", "Մակարոն", "Pasta", ("kg",),
     {"yerevan-city": (r"^(Մակարոն|Սպագետի)", None), "sas": (r"^(Pasta|Spaghetti)\b", None)}),
    ("oil", "Արևածաղկի ձեթ", "Sunflower oil", ("l",),
     {"yerevan-city": (r"^Արևածաղկի ձեթ", r"սփրեյ"), "sas": (r"^Sunflower oil", r"spray")}),
    ("chicken", "Հավ (ամբողջական)", "Whole chicken", ("kg",),
     {"yerevan-city": (r"^Հավ (սառեցված|թարմ)", r"կտրատ|ոսկրահան|ֆիլե"), "sas": (r"^Chicken$", None)}),
    ("potato", "Կարտոֆիլ", "Potatoes", ("kg",),
     {"yerevan-city": (r"^Կարտոֆիլ \(", None), "sas": (r"^(Red )?potato$", None)}),
    ("onion", "Սոխ", "Onions", ("kg",),
     {"yerevan-city": (r"^Սոխ( \(|\s+կգ)", None), "sas": (r"^(Yellow onion|Onion\b)", None)}),
    ("tomato", "Լոլիկ", "Tomatoes", ("kg",),
     {"yerevan-city": (r"^Լոլիկ.*կգ$", r"չեռի|չերի"), "sas": (r"^Tomato(e)?\b", r"cherr")}),
    ("cucumber", "Վարունգ", "Cucumbers", ("kg",),
     {"yerevan-city": (r"^Վարունգ", r"թթու|մարինաց|չերի|չեռի"), "sas": (r"^Cucumber", r"pickled|cherry")}),
    ("apple", "Խնձոր", "Apples", ("kg",),
     {"yerevan-city": (r"^Խնձոր", r"չիր|հյութ"), "sas": (r"^Apple\b", r"juice|dried")}),
    ("coffee", "Սուրճ աղացած", "Ground coffee", ("kg",),
     {"yerevan-city": (r"^Սուրճ աղացած", None), "sas": (r"^Ground coffee", None)}),
]


def matches(products: list[dict], include: str, exclude: str | None, units: tuple[str, ...]) -> list[dict]:
    """Products whose name fits ``include`` but not ``exclude``, priced per one of ``units``; cheapest first."""
    inc, exc = re.compile(include, re.I), re.compile(exclude, re.I) if exclude else None
    hits = [p for p in products if inc.search(p["name"]) and not (exc and exc.search(p["name"]))
            and p.get("unit_price") and p["unit_price"][1] in units]
    return sorted(hits, key=lambda p: (p["unit_price"][0], p["name"]))


def _offer(p: dict) -> dict:
    return {"name": p["name"], "price": p["price"], "unit_price": p["unit_price"][0], "unit": p["unit_price"][1], "url": p["url"]}


def build(prices: dict) -> dict:
    """The basket JSON: per item, each shop's match count and its ``TOP`` cheapest offers per unit."""
    items = []
    for key, hy, en, units, rules in BASKET:
        shops = {}
        for shop in SHOPS:
            hits = matches(prices.get(shop, {}).get("products", []), *rules[shop], units)
            shops[shop] = {"matched": len(hits), "offers": [_offer(p) for p in hits[:TOP]]}
        items.append({"id": key, "hy": hy, "en": en, "units": list(units), "shops": shops})
    fetched = {shop: prices[shop]["fetched_at"] for shop in SHOPS if shop in prices}
    return {"fetched_at": fetched, "items": items}


def main() -> int:
    basket = build(json.loads(PRICES.read_text(encoding="utf-8")))
    fetch.write_json(OUT, basket, indent=1)
    for item in basket["items"]:
        print(item["id"], {s: v["matched"] for s, v in item["shops"].items()},
              {s: v["offers"][0]["unit_price"] if v["offers"] else None for s, v in item["shops"].items()})
    return 0


if __name__ == "__main__":
    sys.exit(main())

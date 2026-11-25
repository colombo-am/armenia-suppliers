"""Parsers for Armenian supermarkets that publish prices on their own sites (see SOURCES.md).

Only facts are kept per product: name, pack size, price, unit price, barcode when the shop shows one,
and the product page address. Images and descriptions are never stored.

- SAS (sas.am): a catalogue section page lists each product's name, price and the shop's own price
  per kg / l / piece. No barcode is shown.
- Yerevan City (yerevan-city.am): its catalogue pages list products through the shop's own JSON
  service (``api/Product/GetByCategory``): name, price, discounted price, sold-by-kg flag. Every
  product page also embeds schema.org ``Product`` data whose ``sku`` is the EAN barcode.
"""
from __future__ import annotations

import html
import json
import re

SAS = "https://www.sas.am"
_SAS_SPLIT = '<a class="product__cover-link" href="'
_SAS_PATH = re.compile(r'(/en/catalog/[\w-]+/(\d+)/)"')
_SAS_NAME = re.compile(r'class="product__name[^"]*">([^<]+)</div>')
_SAS_PRICE = re.compile(r'class="price__text">([\d\s\xa0]+)<span class="price__currency">AMD</span>')
_SAS_PER = re.compile(r'class="card__kg-price">\s*([\d\s\xa0.,]+?)\s*<span class="price__currency">\s*AMD/1?\s*(\w+)\s*</span>')
_LD = re.compile(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', re.S)
_SIZE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(կգ|գր?|լ|մլ|kg|g|gr|l|ml|pcs|հատ|հտ)(?![\w\u0561-\u0587])", re.I)
_SHARED_UNIT = re.compile(r"(\d+(?:[.,]\d+)?)\s*±\s*\d+(?:[.,]\d+)?\s*(կգ|գր?|kg|g|gr)", re.I)
_TOLERANCE = re.compile(r"\s*±\s*\d+(?:[.,]\d+)?\s*(?:%|կգ|գր?|kg|g|gr)?", re.I)
_UNIT = {"կգ": ("kg", 1), "kg": ("kg", 1), "գ": ("kg", 0.001), "գր": ("kg", 0.001), "g": ("kg", 0.001),
         "gr": ("kg", 0.001), "լ": ("l", 1), "l": ("l", 1), "մլ": ("l", 0.001), "ml": ("l", 0.001),
         "pcs": ("pcs", 1), "հատ": ("pcs", 1), "հտ": ("pcs", 1)}


def _number(text: str) -> float:
    return float(re.sub(r"[\s\xa0]", "", text).replace(",", "."))


def pack_size(name: str) -> tuple[float, str] | None:
    """Pack size in base units from a product name: ``("Milk 750ml")`` -> ``(0.75, "l")``; None if absent.

    The last size in the name wins ("2 x 500ml" style multipacks are not multiplied and give 0.5 l);
    weight tolerances ("500±10գր") are ignored.
    """
    name = name.replace("\u2024", ".")  # Armenian full stop used as a decimal point
    found = _SIZE.findall(_TOLERANCE.sub("", _SHARED_UNIT.sub(r"\1\2", name)))
    if not found:
        return None
    amount, unit = found[-1]
    base, factor = _UNIT[unit.lower()]
    return round(_number(amount) * factor, 6), base


def unit_price(price: float, size: tuple[float, str] | None) -> tuple[float, str] | None:
    """Price per kg / l / piece, or None when the pack size is unknown or zero."""
    if not size or size[0] <= 0:
        return None
    return round(price / size[0], 2), size[1]


def parse_sas_section(page: str) -> list[dict]:
    """Products on one SAS catalogue section page (first page only)."""
    out = []
    for card in map(html.unescape, page.split(_SAS_SPLIT)[1:]):
        path, name, price = _SAS_PATH.match(card), _SAS_NAME.search(card), _SAS_PRICE.search(card)
        if not (path and name and price):
            continue
        name = re.sub(r"\s+", " ", name.group(1)).strip()
        item = {"shop": "sas", "id": path.group(2), "name": name, "price": _number(price.group(1)),
                "url": SAS + path.group(1), "barcode": None, "size": pack_size(name)}
        per = _SAS_PER.search(card)
        item["unit_price"] = (round(_number(per.group(1)), 2), per.group(2).lower()) if per else unit_price(item["price"], item["size"])
        out.append(item)
    return out


YEREVAN_CITY = "https://yerevan-city.am"


def parse_yerevan_city_list(items: list[dict]) -> list[dict]:
    """Products from one ``GetByCategory`` answer; the discounted price is the price when there is one.

    Products sold by weight (``isKilogram``) are priced per kg.
    """
    out = []
    for raw in items:
        name, regular = (raw.get("name") or "").strip(), raw.get("price")
        if not name or not regular:
            continue
        price = round(float(raw.get("discountedPrice") or regular), 2)
        size = (1.0, "kg") if raw.get("isKilogram") else pack_size(name)
        out.append({"shop": "yerevan-city", "id": str(raw["id"]), "name": name, "price": price,
                    "regular_price": round(float(regular), 2), "category": raw.get("categoryName"),
                    "url": f"{YEREVAN_CITY}/shop/product-details/{raw['id']}", "barcode": None,
                    "size": size, "unit_price": unit_price(price, size)})
    return out


def parse_yerevan_city_product(page: str, url: str) -> dict | None:
    """The product on one Yerevan City product page, from its schema.org data; None when absent or priceless."""
    for block in _LD.findall(page):
        try:
            data = json.loads(block)
        except json.JSONDecodeError:
            continue
        if not isinstance(data, dict) or data.get("@type") != "Product":
            continue
        offer = data.get("offers") or {}
        if offer.get("price") is None or offer.get("priceCurrency", "AMD") != "AMD":
            return None
        name = (data.get("name") or "").strip()
        sku = str(data.get("sku") or "").strip()
        price = round(float(offer["price"]), 2)
        size = pack_size(name)
        return {"shop": "yerevan-city", "id": url.rstrip("/").rsplit("/", 1)[-1], "name": name, "price": price,
                "url": url, "barcode": sku if re.fullmatch(r"\d{8}|\d{12,14}", sku) else None,
                "size": size, "unit_price": unit_price(price, size)}
    return None

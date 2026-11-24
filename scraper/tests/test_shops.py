import json

import pytest

import shops as S

SAS_CARD = ('<a class="product__cover-link" href="/en/catalog/moloko/592290/"></a> <img alt="x">'
            '<div class="product__name hidden-sm">Milk &quot;Dili&quot; 750ml, richness: 3.2%</div>'
            '<div class="price__new"> <span class="price__text">1\xa0090 <span class="price__currency">AMD</span></span>'
            '</div> <span class="card__kg-price"> 1&nbsp;453 <span class="price__currency"> AMD/1l </span> </span>')


@pytest.mark.parametrize("name,size", [
    ("Milk \"Dili\" 750ml, richness: 3.2%", (0.75, "l")),
    ("Կաթ «Մարիաննա» 1լ", (1.0, "l")),
    ("Բաստուրմա Դվին «Բեկոն» կգ", None),
    ("Հնդկաձավար 900գ", (0.9, "kg")),
    ("Rice 1.5 kg", (1.5, "kg")),
    ("Eggs 10 pcs", (10.0, "pcs")),
])
def test_pack_size(name, size):
    assert S.pack_size(name) == size


def test_sas_section_card():
    [item] = S.parse_sas_section(SAS_CARD.replace("1\xa0090", "1&nbsp;090"))
    assert item["name"] == 'Milk "Dili" 750ml, richness: 3.2%' and item["price"] == 1090.0
    assert item["unit_price"] == (1453.0, "l") and item["url"] == "https://www.sas.am/en/catalog/moloko/592290/"
    assert item["barcode"] is None and item["id"] == "592290"


def test_sas_card_without_shop_unit_price_falls_back_to_pack_size():
    card = SAS_CARD.split('<span class="card__kg-price">')[0]
    [item] = S.parse_sas_section(card)
    assert item["unit_price"] == (1453.33, "l")


def ld(product):
    return f'<script type="application/ld+json">{json.dumps(product, ensure_ascii=False)}</script>'


def test_yerevan_city_product_keeps_barcode_and_drops_description():
    page = ld({"@type": "Organization"}) + ld({
        "@type": "Product", "name": "Կաթ «Դիլի» 1լ", "description": "long text", "image": "x.png",
        "sku": "4850001234567", "offers": {"@type": "Offer", "price": 889.956, "priceCurrency": "AMD"}})
    item = S.parse_yerevan_city_product(page, "https://yerevan-city.am/shop/product-details/13")
    assert item == {"shop": "yerevan-city", "id": "13", "name": "Կաթ «Դիլի» 1լ", "price": 889.96,
                    "url": "https://yerevan-city.am/shop/product-details/13", "barcode": "4850001234567",
                    "size": (1.0, "l"), "unit_price": (889.96, "l")}


@pytest.mark.parametrize("product", [
    {"@type": "Product", "name": "X", "sku": "1", "offers": {}},
    {"@type": "Product", "name": "X", "offers": {"price": 5, "priceCurrency": "USD"}},
])
def test_yerevan_city_without_usable_price(product):
    assert S.parse_yerevan_city_product(ld(product), "u/1") is None


def test_yerevan_city_internal_code_is_not_a_barcode():
    page = ld({"@type": "Product", "name": "X", "sku": "12345", "offers": {"price": 5, "priceCurrency": "AMD"}})
    assert S.parse_yerevan_city_product(page, "u/1")["barcode"] is None

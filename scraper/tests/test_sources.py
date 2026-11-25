import sources as S

GC = '''<div class="product-cart no-running-line btn-uplift" id="product_block_956">
 <a href="https://grandcandy.am/product/snowman-dragee-50g" class="img"></a>
 <a href="https://grandcandy.am/product/snowman-dragee-50g"><p class="font-16 bold product-cart-name mb-2"> Դրաժե կրեմային <br /> «Ձնեմարդ»<br />
 <span class="text-secondary font-weight-bold">50 գ</span> </p></a>
 <span class="price-number price-single">270</span> <span class="price-currency"> դրամ / հատ </span></div>
<div class="product-cart x"><a href="https://grandcandy.am/product/no-price"></a></div>'''

NR = '''<div class="product-item-info stock_block"><a class="product-item-link" href="https://www.narim.am/am/makaron-tom-50.html"> Մակարոն Թոմադինի, 500գ </a>
<span id="product-price-2755" data-price-amount="750" data-price-type="finalPrice" class="price-wrapper "></span></div>
<div class="product-item-info"><a class="product-item-link" href="https://www.narim.am/am/makaron-tom-50.html"> Մակարոն Թոմադինի, 500գ </a>
<span data-price-amount="750" data-price-type="finalPrice"></span></div>'''


def test_grand_candy_card_keeps_size_and_skips_priceless():
    [item] = S.parse_grand_candy(GC, "Christmas")
    assert item["name"] == "Դրաժե կրեմային «Ձնեմարդ» 50 գ" and item["price"] == 270.0
    assert item["unit_price"] == (5400.0, "kg") and item["id"] == "snowman-dragee-50g" and item["category"] == "Christmas"


def test_grand_candy_categories_from_sitemap():
    sm = "<loc>https://grandcandy.am/product-category/wafers/</loc><loc>https://grandcandy.am/product-category/biscuits </loc><loc>https://grandcandy.am/shop/</loc>"
    assert S.grand_candy_categories(sm) == ["https://grandcandy.am/product-category/biscuits/", "https://grandcandy.am/product-category/wafers/"]


def test_narim_cards_once_per_product():
    [item] = S.parse_narim(NR)
    assert item["name"] == "Մակարոն Թոմադինի, 500գ" and item["price"] == 750.0 and item["unit_price"] == (1500.0, "kg")


def test_narim_categories_skip_products_and_queries():
    home = '<a href="https://www.narim.am/am/foods2/pasta.html"><a href="https://www.narim.am/am/makaron-tom-50.html"><a href="https://www.narim.am/am/foods2/pasta.html?p=2">'
    assert S.narim_categories(home) == ["https://www.narim.am/am/foods2/pasta.html"]


def test_food_depot_page():
    doc = {"data": [{"id": 130, "name": "Լիկյոր 0․7 լ", "price": "14500.0000", "url_key": "x"},
                    {"id": 1, "name": "Free", "price": "0"}], "meta": {"last_page": 29}}
    items, last = S.parse_food_depot(doc)
    assert last == 29 and [i["id"] for i in items] == ["130"] and items[0]["url"] == "https://fooddepot.am/shop/products/x"


def test_grand_candy_further_pages_in_order():
    page = ('<a href="https://grandcandy.am/product-category/chocolates?page=3&category_id=1">'
            '<a href="https://grandcandy.am/product-category/chocolates?page=2&amp;category_id=1">'
            '<a href="https://grandcandy.am/eng/product-category/chocolates?page=">')
    assert S.grand_candy_pages(page, "https://grandcandy.am/product-category/chocolates/") == [
        "https://grandcandy.am/product-category/chocolates?page=2&category_id=1",
        "https://grandcandy.am/product-category/chocolates?page=3&category_id=1"]

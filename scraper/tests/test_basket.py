import basket as B


def p(name, unit_price, unit="kg"):
    return {"name": name, "price": unit_price, "unit_price": [unit_price, unit], "url": "u"}


def test_matches_filters_by_pattern_exclusion_and_unit_cheapest_first():
    items = [p("Կաթ «Ա» 3.2% 1լ", 600, "l"), p("Կաթ «Բ» 3.2% 1լ", 500, "l"), p("Կաթ «Գ» ա/լ 3.2% 1լ", 100, "l"),
             p("Կաթ «Դ» 3.2% 200գր", 50), {"name": "Կաթ «Ե» 3.2%", "price": 1, "unit_price": None, "url": "u"}]
    assert [h["name"] for h in B.matches(items, r"^Կաթ «.*3[.,]2%", r"ա/լ", ("l",))] == ["Կաթ «Բ» 3.2% 1լ", "Կաթ «Ա» 3.2% 1լ"]


def test_build_keeps_top_offers_and_counts_per_shop(monkeypatch):
    monkeypatch.setattr(B, "BASKET", [("sugar", "Շ", "S", ("kg",), {"yerevan-city": (r"^Շաքարավազ", None), "sas": (r"^Sugar", None)})])
    monkeypatch.setattr(B, "TOP", 1)
    prices = {"yerevan-city": {"fetched_at": "t1", "products": [p("Շաքարավազ 1կգ", 400), p("Շաքարավազ 5կգ", 380)]},
              "sas": {"fetched_at": "t2", "products": []}}
    out = B.build(prices)
    assert out["fetched_at"] == {"yerevan-city": "t1", "sas": "t2"}
    shops = out["items"][0]["shops"]
    assert shops["yerevan-city"] == {"matched": 2, "offers": [{"name": "Շաքարավազ 5կգ", "price": 380, "unit_price": 380, "unit": "kg", "url": "u"}]}
    assert shops["sas"] == {"matched": 0, "offers": []}

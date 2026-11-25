import json

import collect as C
import fetch


def test_yerevan_city_category_reads_every_page(monkeypatch):
    calls = []

    def fake(url, data=None, headers=None):
        page = json.loads(data)["page"]
        calls.append(page)
        return json.dumps({"success": True, "data": {"pageCount": 2, "list": [
            {"id": page, "name": f"P{page} 1լ", "price": 100.0, "discountedPrice": 0}]}})

    monkeypatch.setattr(fetch, "request", fake)
    assert [i["id"] for i in C.yerevan_city_category(22)] == ["1", "2"] and calls == [1, 2]


def test_a_failing_shop_is_reported_not_fatal(monkeypatch):
    def broken(_):
        raise fetch.Unreadable("down")
    monkeypatch.setattr(C, "yerevan_city_category", broken)
    monkeypatch.setattr(C, "sas_section", lambda slug: [{"shop": "sas", "id": "1", "name": "A"}, {"shop": "sas", "id": "1", "name": "A"}])
    r = C.collect()
    assert r["yerevan-city"]["error"] == "down" and r["yerevan-city"]["products"] == []
    assert len(r["sas"]["products"]) == 1

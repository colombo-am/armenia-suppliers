import collect as C
import fetch


def test_a_failing_source_is_reported_and_duplicates_are_dropped(monkeypatch):
    def broken():
        raise fetch.Unreadable("down")
    item = {"source": "narim", "id": "1", "name": "A", "price": 5.0, "unit_price": (10.0, "kg"), "url": "u"}
    monkeypatch.setattr(C, "READERS", {"fooddepot": broken, "narim": lambda: [item, dict(item)]})
    r = C.collect()
    assert r["fooddepot"]["error"] == "down" and r["fooddepot"]["products"] == []
    assert len(r["narim"]["products"]) == 1
    web = C.for_web(r)
    assert web["products"] == [["narim", "A", 5.0, 10.0, "kg", "u", None]]
    assert web["sellers"]["narim"]["count"] == 1 and web["sellers"]["fooddepot"]["count"] == 0


def test_food_depot_reads_every_page(monkeypatch):
    pages = []

    def fake(url):
        pages.append(url)
        page = int(url.split("page=")[1].split("&")[0])
        return '{"data":[{"id":%d,"name":"P%d","price":"10"}],"meta":{"last_page":2}}' % (page, page)

    monkeypatch.setattr(fetch, "request", fake)
    assert [i["id"] for i in C.food_depot()] == ["1", "2"] and len(pages) == 2


def test_yerevan_city_reads_every_page_of_non_custom_categories(monkeypatch):
    import json
    calls = []

    def fake(url, data=None, headers=None):
        body = json.loads(data)
        calls.append((url.rsplit("/api/", 1)[1], body.get("categoryId"), body.get("page")))
        if url.endswith("GetParentCategories"):
            return json.dumps({"success": True, "data": {"categories": [{"id": 9, "isCustom": True}, {"id": 22, "isCustom": False}]}})
        return json.dumps({"success": True, "data": {"pageCount": 2, "list": [
            {"id": body["page"], "name": f"Կաթ {body['page']} 1լ", "price": 500.0, "discountedPrice": 0}]}})

    monkeypatch.setattr(fetch, "request", fake)
    items = C.yerevan_city()
    assert [i["id"] for i in items] == ["1", "2"] and {i["source"] for i in items} == {"yerevancity"}
    assert ("Product/GetByCategory", 9, 1) not in calls

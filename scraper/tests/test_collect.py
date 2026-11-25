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

import json
import sqlite3

from tasks.native_finance.owner_pulse import store
from test_owner_pulse import reports, build_configured_intake_preview


def test_history_keeps_linked_tail_and_replaces_only_its_channel():
    files, period = reports("wildberries")
    view = build_configured_intake_preview("wildberries", "7100", files, period, reviewed_path=None)
    item = {"periods": period.split(",")}
    rows = view["skuBasis"]["rows"]
    assert rows and rows[0]["refs"]
    seed = rows[0]
    db = sqlite3.connect(":memory:")
    def write(key, n):
        view["skuBasis"]["rows"] = [dict(seed, sku=str(i)) for i in range(n)] + [dict(seed, sku="missing", refs=[])]
        store(db, key, str(n), item, view)
    def read(key):
        raw, = db.execute("SELECT payload FROM trends_v1 WHERE channel=?", (key,)).fetchone()
        return [r["sku"] for r in json.loads(raw)["partial"]["rows"]]
    try:
        write("a", 101)
        write("b", 21)
        write("a", 101)
        assert read("a") == list(map(str, range(101)))
        write("a", 19)
        assert read("a") == list(map(str, range(19)))
        assert read("b") == list(map(str, range(21)))
    finally:
        db.close()


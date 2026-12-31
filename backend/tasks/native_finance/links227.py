"""Confirmed product mappings. Transaction boundaries belong to the caller."""
import json


_FIELDS = ("market", "store", "sku", "unit", "supplier", "article", "product")


def _text(value):
    if not isinstance(value, str) or not value or value.strip() != value:
        raise ValueError("Expected a nonempty identifier")
    return value


def save(db, channel, links: list):
    _text(channel)
    if not isinstance(links, list):
        raise ValueError("Expected a list of links")
    suppliers, local, unique = {}, {}, {}
    for link in links:
        if not isinstance(link, dict) or link.get("confirmed") is not True:
            raise ValueError("Unconfirmed link")
        values = tuple(_text(link.get(field)) for field in _FIELDS)
        market, store, sku, unit, supplier, article, product = values
        if suppliers.setdefault((supplier, article, unit), product) != product:
            raise ValueError("Conflicting supplier product")
        if local.setdefault((market, store, sku), product) != product:
            raise ValueError("Conflicting shop product")
        unique[values] = dict(zip(_FIELDS, values), confirmed=True)

    # One write replaces the whole snapshot, including an explicitly empty list.
    payload = json.dumps(list(unique.values()), ensure_ascii=False)
    db.execute("CREATE TABLE IF NOT EXISTS links227 "
               "(channel TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL)")
    db.execute("INSERT INTO links227(channel, payload) VALUES (?, ?) "
               "ON CONFLICT(channel) DO UPDATE SET payload=excluded.payload", (channel, payload))


def recall(db, channel) -> list:
    _text(channel)
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='links227'").fetchone():
        return []
    row = db.execute("SELECT payload FROM links227 WHERE channel=?", (channel,)).fetchone()
    return json.loads(row[0]) if row else []

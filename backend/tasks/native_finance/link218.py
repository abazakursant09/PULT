"""Group one shop's operations by explicit loss references only."""
from collections import defaultdict


def _text(value):
    return isinstance(value, str) and bool(value) and value.strip() == value


def _valid(row):
    kind = row.get("kind")
    return (
        kind in ("loss", "payment", "reversal")
        and type(row.get("amount")) is int and row["amount"] > 0
        and all(_text(row.get(k)) for k in ("id", "case", "ref", "label"))
        and "sku" in row and (row["sku"] is None or _text(row["sku"]))
        and "parent" in row
        and (_text(row["parent"]) if kind == "reversal" else row["parent"] is None)
        and (kind != "loss" or row["id"] == row["case"])
    )


def link(rows) -> dict:
    """Keep first copies in input order; resolve parents only after indexing all IDs."""
    by_id = {}
    cases = defaultdict(list)
    blocked = set()
    unique = []
    for row in rows:
        op = row.get("id")
        case = row.get("case")
        if _text(case) and not _valid(row):
            blocked.add(case)
        if _text(op):
            payload = {k: v for k, v in row.items() if k != "ref"}
            versions = by_id.setdefault(op, [])
            if any(payload == other for other in versions):
                continue
            versions.append(payload)
        unique.append(row)
        if _text(case):
            cases[case].append(row)
        if row.get("kind") == "loss" and _text(op) and op != case:
            blocked.add(op)

    for op, versions in by_id.items():
        if len(versions) > 1:
            blocked.add(op)
            blocked.update(v["case"] for v in versions if _text(v.get("case")))

    for case, items in cases.items():
        if sum(r.get("kind") == "loss" for r in items) != 1:
            blocked.add(case)
        if len({r["sku"] for r in items if _text(r.get("sku"))}) > 1:
            blocked.add(case)

    for row in unique:
        parent = row.get("parent")
        if not _text(parent):
            continue
        case = row.get("case")
        targets = by_id.get(parent, [])
        if (row.get("kind") != "reversal" or len(targets) != 1
                or targets[0].get("kind") != "payment" or targets[0].get("case") != case):
            if _text(case):
                blocked.add(case)
            blocked.update(t["case"] for t in targets if _text(t.get("case")))

    return dict(
        groups=[items for case, items in cases.items() if case not in blocked],
        review=[r for r in unique if not _text(r.get("case")) or r["case"] in blocked],
    )

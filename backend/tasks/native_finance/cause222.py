"""Count explicit return reasons once per physical source address."""
from collections import Counter, defaultdict
import re

from .model import norm
from .return_reasons import _MISSING


def clean_cause(value):
    if not isinstance(value, str):
        return None
    text = " ".join(value.split())
    if (norm(text) in _MISSING | {"не указана", "неизвестна", "нет данных"}
            or len(text) > 128 or not text.isprintable() or not any(c.isalpha() for c in text)
            or text.startswith(("=", "+", "-", "@"))
            or re.search(r"[<>@]|https?://|www\.|(?:\d[ ():.-]*){7}", text, re.I)):
        return None
    return text


def cause(items: list) -> dict:
    cases = defaultdict(set)
    titles = {}
    unknown = 0
    for item in items:
        address = item.get("address")
        if not isinstance(address, str) or not address.strip():
            unknown += 1
            continue
        title = clean_cause(item.get("cause"))
        key = norm(title) if title and item.get("status") != "hold" else None
        cases[address.strip()].add(key)
        if key:
            titles.setdefault(key, title)

    counts = Counter()
    for reasons in cases.values():
        if len(reasons) != 1 or None in reasons:
            unknown += 1
        else:
            counts[next(iter(reasons))] += 1
    leaders = counts.most_common(2)
    top, count = None, 0
    if not leaders:
        note = "Нет возвратов с однозначно указанной причиной."
    elif len(leaders) == 2 and leaders[0][1] == leaders[1][1]:
        note = "Несколько причин указаны одинаково часто. Единой ведущей причины нет."
    else:
        key, count = leaders[0]
        top = titles[key]
        note = "Учтены только явно указанные причины возвратов. Это не подтверждение дефекта."
    return dict(top=top, count=count, unknown=unknown, note=note)

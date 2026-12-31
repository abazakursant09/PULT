"""Read already store-scoped XLSX bytes. Never join charges to orders by proximity."""
from datetime import date, datetime

from .model import identifier, money, norm
from .return_basis_wb import _srid
from .sku_basis_wb import _positive_quantity
from .wb import _RUB
from .xlsx import read_xlsx


# Require the charge and every route dimension on the same physical row.
_SERVICE = "информация об услуге/"
_ROUTE = {
    "wildberries": ("код номенклатуры", "srid", "дата начисления логистики",
                     "услуги по доставке товара покупателю", "склад", "регион",
                     "обоснование для оплаты", "rrd id", "валюта"),
    "ozon": ("sku", "номер отправления", "дата начисления", "сумма итого, руб.",
             "название склада", "регион доставки", "группа услуг", "тип начисления", "id начисления"),
    "yandex": ("ваш sku", "номер заказа", _SERVICE + "дата оказания услуги",
               _SERVICE + "стоимость услуги", "склад", "регион доставки", _SERVICE + "услуга"),
}
_SKU = {"wildberries": "артикул wb", "ozon": "sku", "yandex": "ваш sku"}
_REVIEW = {"id отзыва", "дата отзыва", "оценка", "недостатки"}


def _empty():
    return {"routes256": [], "quality247": {}}


def _text(value):
    if not isinstance(value, str) or norm(value) in {"", "-", "—", "нет", "null", "0"}:
        raise ValueError
    return value.strip()


def _day(sheet, value):
    raw = sheet.source_date(value)
    if not isinstance(raw, str):
        raise ValueError
    if len(raw) == 10 and raw[2] == ".":
        return datetime.strptime(raw, "%d.%m.%Y").date().isoformat()
    parsed = date.fromisoformat(raw).isoformat()
    if raw != parsed:
        raise ValueError
    return parsed


def _periods(periods):
    spans = []
    for period in periods.split(",") if isinstance(periods, str) else periods:
        start, end = period.strip().split("/")
        if (date.fromisoformat(start).isoformat() != start or date.fromisoformat(end).isoformat() != end
                or end < start):
            raise ValueError
        spans.append((start, end))
    spans.sort()
    if any(a[1] >= b[0] for a, b in zip(spans, spans[1:])):
        raise ValueError
    return spans


def _charge(market, row):
    if "валюта" in row and norm(row["валюта"]) not in _RUB:
        return False
    if market == "ozon":
        return (norm(row["группа услуг"]) == "услуги доставки"
                and norm(row["тип начисления"]) == "логистика")
    if market == "yandex":
        return norm(row[_SERVICE + "услуга"]) == "доставка"
    return norm(row["обоснование для оплаты"]) in {"логистика", "доставка"}


def extract(market, files, periods):
    """Return JSON-ready evidence for one admitted market/store; periods are inclusive."""
    if market not in _ROUTE:
        return _empty()
    routes, reviews, operations = {}, {}, {}
    fields = _ROUTE[market]
    sku, order, day, price, warehouse, region = fields[:6]
    try:
        spans = _periods(periods)
        for file_no, raw in enumerate(files, 1):
            for sheet_no, sheet in enumerate(read_xlsx(raw), 1):
                columns = None
                for number, cells in sheet.rows:
                    names = [norm(v) for v in cells.values() if norm(v)]
                    route = set(fields).union({"количество"}).issubset(names)
                    review = (_REVIEW | {_SKU[market]}).issubset(names)
                    if route or review:
                        if columns is not None or route == review or len(names) != len(set(names)):
                            return _empty()
                        columns = {norm(v): c for c, v in cells.items() if norm(v)}
                        is_review = review
                        continue
                    if not columns:
                        continue
                    row = {key: cells.get(c) for key, c in columns.items()}
                    ref = f"Файл {file_no}, лист {sheet_no}, строка {number}"
                    try:
                        stamp = _day(sheet, row["дата отзыва" if is_review else day])
                        period = next((a + "/" + b for a, b in spans if a <= stamp <= b), None)
                        if not period:
                            continue
                        if is_review:
                            review_id = identifier(row["id отзыва"])
                            if review_id in reviews:
                                reviews[review_id] = None
                                continue
                            reviews[review_id] = None
                            rating = _positive_quantity(row["оценка"])
                            if not rating or rating > 5:
                                continue
                            issue = _text(row["недостатки"])
                            if norm(issue).strip(".! ") in {"нет недостатков", "не выявлено", "нет"}:
                                continue
                            item = dict(id=review_id, date=stamp, rating=rating, issue=issue, ref=ref)
                            reviews[review_id] = (identifier(row[_SKU[market]]), item)
                            continue
                        if not _charge(market, row):
                            continue
                        product = identifier(row[sku])
                        link = _srid(row[order]) if market == "wildberries" else identifier(row[order])
                        if not link:
                            continue
                        key = (product, link)
                        # Reserve even incomplete rows so a later repeat cannot repair a conflict.
                        duplicate = key in routes
                        routes[key] = None
                        if market != "yandex":
                            op = identifier(row["rrd id" if market == "wildberries" else "id начисления"])
                            if op in operations:
                                routes[operations[op]] = routes[key] = None
                                continue
                            operations[op] = key
                        if duplicate:
                            continue
                        qty = _positive_quantity(row["количество"])
                        cost = int(money(row[price]) * 100) * (-1 if market == "ozon" else 1)
                        item = dict(sku=product, period=period, order=link, warehouse=_text(row[warehouse]),
                                    region=_text(row[region]), qty=qty, delivery=cost, ref=ref)
                        if qty and cost > 0:
                            routes[key] = item
                    except ValueError:
                        continue
    except (ValueError, TypeError):
        return _empty()
    result = _empty()
    result["routes256"] = [route for route in routes.values() if route]
    for entry in reviews.values():
        if entry:
            product, item = entry
            result["quality247"].setdefault(product, {"reviews": []})["reviews"].append(item)
    return result

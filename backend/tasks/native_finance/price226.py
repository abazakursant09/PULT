"""Read explicit supplier price tiers from parsed XLSX sheets."""
import re
from decimal import Decimal

from .model import identifier, money, norm


_ALIASES = {
    "supplier": {"поставщик", "наименование поставщика", "название поставщика", "контрагент"},
    "article": {"артикул", "арт", "артикул поставщика", "арт поставщика",
                "артикул товара", "sku поставщика", "код товара"},
    "unit": {"ед", "ед изм", "ед измерения", "единица", "единица измерения", "единица изм"},
    "price": {"цена", "цена за единицу", "цена за ед", "цена за шт", "закупочная цена",
              "цена поставщика", "цена закупки", "оптовая цена", "цена с ндс", "цена без ндс"},
    "minimum": {"от", "от шт", "мин кол-во", "мин количество", "минимальное количество",
                "минимальная партия", "минимальный заказ", "мин партия", "количество от",
                "кол-во от", "порог скидки", "порог скидки шт", "скидка от", "скидка от шт",
                "минимум", "минимум шт", "moq"},
    "currency": {"валюта", "валюта цены", "код валюты"},
}
_NAMES = {name: field for field, names in _ALIASES.items() for name in names}
_RUB = {"руб", "р", "рублей", "рубли", "rub", "₽"}
_REQUIRED = {"supplier", "article", "unit", "price"}


def _label(cell):
    return " ".join(re.sub(r"[.,:;/()]+", " ", norm(cell)).split())


def _header(row):
    fields = {}
    rubles = False
    invalid = False
    for col, cell in row.items():
        name = _label(cell)
        parts = name.split()
        priced = bool(_RUB.intersection(parts))
        if priced:
            name = " ".join(p for p in parts if p not in _RUB)
        field = _NAMES.get(name)
        if field is None:
            if {"цена", "валюта", "скидка", "порог", "мин", "usd", "eur", "cny", "$", "€"}.intersection(parts):
                invalid = True
            continue
        if field in fields:
            invalid = True
        fields[field] = col
        if field == "price":
            rubles = priced
    if len(_REQUIRED.intersection(fields)) < 3:
        return None
    if invalid or not _REQUIRED.issubset(fields) or not (rubles or "currency" in fields):
        raise ValueError
    return fields


def _offer(row, cols, ref):
    if "currency" in cols and _label(row.get(cols["currency"])) not in _RUB:
        raise ValueError
    supplier = row.get(cols["supplier"])
    unit = row.get(cols["unit"])
    if not norm(unit) or norm(supplier) in {"", "-", "—", "?", "неизвестно", "не указан", "н/д"}:
        raise ValueError
    raw = row.get(cols["price"])
    price = money(raw)
    if price <= 0 or (isinstance(raw, Decimal) and raw != price):
        raise ValueError
    qty = row.get(cols.get("minimum"))
    minimum = "1" if qty in (None, "") else identifier(qty)
    if not re.fullmatch(r"[0-9]+", minimum) or int(minimum) <= 0:
        raise ValueError
    return dict(supplier=identifier(supplier), article=identifier(row.get(cols["article"])),
                unit=identifier(unit), price=int(price * 100), minimum=int(minimum), ref=ref)


def parse(sheets) -> list[dict] | None:
    offers = {}
    other=False
    try:
        for tab, sheet in enumerate(sheets or (), 1):
            cols = None
            count = 0
            for line, row in sheet.rows:
                if cols is None and line>30:
                    break
                if not any(v not in (None, "") for v in row.values()):
                    continue
                if cols is None:
                    cols = _header(row)
                    continue
                offer = _offer(row, cols, f"Лист {tab}, строка {line}")
                key = tuple(offer[k] for k in ("supplier", "article", "unit", "minimum"))
                if key in offers and offers[key]["price"] != offer["price"]:
                    return []
                offers.setdefault(key, offer)
                count += 1
            if cols and not count:
                return []
            if not cols and sheet.rows:
                other=True
    except (ValueError, ArithmeticError):
        return []
    if other and offers:
        return []
    return list(offers.values()) if offers else None

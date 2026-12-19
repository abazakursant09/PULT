"""Project Ozon originals onto a confirmed realization basis."""

import calendar
from collections import defaultdict
from datetime import date
from decimal import Decimal as D
import re

from . import explain_ozon as realization
from .model import headers, identifier, money as source_money, norm
from .xlsx import ReportError
from .sku_movement import Product, Window, compare_forms, compare_windows, gap


ZERO = D(0)

def month_dates(period):
    year, month = map(int, period.split("-"))
    return date(year, month, 1), date(year, month, calendar.monthrange(year, month)[1])

_SHOP = re.compile(r"(?:id\s*магазина|идентификатор\s+магазина)\s*[:№]?\s*([1-9]\d{0,19})\b", re.I)

_SHOP_LABELS = {"id магазина", "идентификатор магазина"}

_OZ_BASIS = "Реализация после возвратов, до удержаний и себестоимости"

_PARTS = ("Продажи", "Возвраты")

def _shop_id(sheet):
    values = set()
    for _, row in sheet.rows[:12]:
        for col, value in row.items():
            if norm(value) in _SHOP_LABELS and re.fullmatch(r"[1-9]\d{0,19}", str(row.get(col+1, ""))):
                values.add(str(row[col+1]))
            if isinstance(value, str):
                values.update(_SHOP.findall(value))
    return next(iter(values)) if len(values) == 1 else None

def _ozon_rows(sheet, report, items):
    columns = []
    for i, (n, top) in enumerate(sheet.rows[:39]):
        if i+1 == len(sheet.rows) or sheet.rows[i+1][0] != n+1:
            continue
        h = headers(top, (realization.ozon._SKU, "Артикул", "Название товара"))
        bottom = headers(sheet.rows[i+1][1], (realization.ozon._SALES, realization.ozon._RETURNS))
        if h and bottom and (norm(top.get(bottom[realization.ozon._SALES])),
                             norm(top.get(bottom[realization.ozon._RETURNS]))) == ("реализовано", "возвращено клиентом"):
            columns.append((i+2, h[realization.ozon._SKU],
                            bottom[realization.ozon._SALES], bottom[realization.ozon._RETURNS]))
    if len(columns) != 1:
        raise ReportError("Не удалось найти исходные строки по SKU.")
    start, col, income, reversal = columns[0]
    matches = defaultdict(list)
    evidence = defaultdict(lambda: defaultdict(list))
    for n, row in sheet.rows[start:]:
        if row.get(1) not in (None, "") and row.get(col) not in (None, ""):
            key = identifier(row[col])
            matches[key].append(n)
            for label, amount_col in zip(_PARTS, (income, reversal), strict=True):
                if source_money(row.get(amount_col), blank=ZERO):
                    evidence[key][label].append(n)
    if matches.keys() != items.keys() or sum(map(len, matches.values())) != report.rows:
        raise ReportError("Номера строк по SKU не подтверждены.")
    data = {}
    for key, (sales, returned) in items.items():
        origin = realization._SOURCE[report.format].capitalize()
        locators = {}
        for label in _PARTS:
            rows = evidence[key][label]
            preview = ", ".join(map(str, rows[:4])) + (f" и ещё {len(rows)-4}" if len(rows) > 4 else "")
            locators[label] = (f"{origin}, строки {preview}" if rows
                               else f"{origin}: по этому SKU нет ненулевых строк этой статьи")
        data[key] = Product({_PARTS[0]:sales,_PARTS[1]:-returned}, locators)
    return data

def _ozon_groups(books):
    grouped, files = defaultdict(dict), defaultdict(list)
    extra = []
    order_sheets = {}
    for book in books:
        read = realization._read(book)
        if read is None:
            extra.append(book)
            continue
        sheet, report, document, period = read
        if report.format in grouped[period]:
            raise ReportError("Несколько разных XLSX одной формы за один месяц Ozon.")
        items = realization._items(sheet, report)
        grouped[period][report.format] = (realization._View(period, document, items), _shop_id(sheet),
                                          _ozon_rows(sheet, report, items))
        if report.format == realization._ORDER:
            order_sheets[period] = sheet
        files[period].append(book)
    for forms in grouped.values():
        if len({v.document for v, _, _ in forms.values()}) != 1:
            raise ReportError("Формы Ozon относятся к разным документам.")
        if len({shop for _, shop, _ in forms.values() if shop}) > 1:
            raise ReportError("В двух формах Ozon указан разный магазин.")
    return grouped, files, extra, order_sheets

def _ozon_movement(groups, active_period):
    needed = {realization._MONTHLY, realization._ORDER}
    two = sorted(groups)[-2:]
    windows = []
    form_check = None
    for period in two:
        forms = groups[period]
        if forms.keys() != needed:
            continue
        mv, ms, mp = forms[realization._MONTHLY]
        ov, os, op = forms[realization._ORDER]
        if period == active_period:
            form_check = compare_forms(Window(("ozon", mv.document), *month_dates(period), _OZ_BASIS, mp),
                                       Window(("ozon", ov.document), *month_dates(period), _OZ_BASIS, op),
                                       "Месячный отчёт", "Позаказный отчёт")
        # A contract or an equal SKU is not, on its own, proof of the same shop.
        if ms and os and ms == os:
            consistent = {k: op[k] for k in mv.items.keys() & ov.items.keys() if mv.items[k] == ov.items[k]}
            windows.append(Window(("ozon", ms), *month_dates(period), _OZ_BASIS, consistent))
    if len(two) < 2:
        movement = gap("Для сравнения по SKU добавьте месячный и позаказный отчёты за второй соседний месяц того же магазина.", _OZ_BASIS)
    elif len(windows) < 2:
        movement = gap("Для сравнения нужны обе формы за каждый месяц и один подтверждённый ID магазина в отчётах. "
                       "По совпадению SKU или номера договора магазин не определяем.", _OZ_BASIS)
    else:
        movement = compare_windows(*windows, "Включены только SKU, по которым совпали строки двух форм. "
                                   "Комиссия, логистика, реклама и себестоимость не включены: это не прибыль.")
    return movement, form_check

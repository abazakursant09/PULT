"""Optional explicit cohort columns on admitted financial sheets, not native fields."""
from decimal import Decimal
import re

from .funnel200 import STAGES, calculate_funnel, compare_skus

_SKU = {"wildberries": "Код номенклатуры", "ozon": "SKU", "yandex": "Ваш SKU"}
_NAMES = ("Показы", "Переходы", "Корзина", "Заказы", "Выкупы")
_COLUMNS = tuple("Воронка: " + name for name in (
    "когорта", "единица", "вложенность подтверждена", *_NAMES))
_UNITS = {"unique_users": "уникальные пользователи", "unique_sessions": "уникальные сеансы"}


def _hold(reason, *refs):
    return dict(status="hold", lines=[reason], refs=list(refs))


def _count(value):
    if isinstance(value, Decimal) and value.is_finite() and 0 <= value < 10**15 and value == int(value):
        return int(value)
    if re.fullmatch(r"[0-9]{1,15}", str(value)):
        return int(value)
    return None

def project(market, store, books, preview):
    from .native_intake import _CHECKS

    if market not in _SKU:
        return _hold("Неизвестная площадка для воронки.")
    expected = preview.get("intake", {}).get("periods", ())
    records, sources = {}, {}
    scope = None
    for file_no, (raw, sheets) in enumerate(books.items(), 1):
        for sheet_no, sheet in enumerate(sheets, 1):
            location = f"Файл {file_no}, лист {sheet_no}"
            headers = [(i, num, row) for i, (num, row) in enumerate(sheet.rows)
                       if any(isinstance(v, str) and v in _COLUMNS for v in row.values())]
            if not headers:
                continue
            if len(headers) != 1:
                return _hold("Повтор заголовка воронки: проверьте границы таблицы.", location)
            start, number, header = headers[0]
            cols = []
            for name in (_SKU[market], *_COLUMNS):
                matches = [k for k, v in header.items() if v == name]
                if len(matches) != 1:
                    return _hold(f"Нужна одна колонка «{name}».", f"{location}, строка {number}")
                cols.append(matches[0])
            try:
                spans = _CHECKS[market]([(raw, (sheet,))], store, expected)
                if len(spans) != 1 or (expected and not spans.issubset(expected)):
                    raise ValueError()
                span, = spans
                begin, end = span.split("/")
            except ValueError:
                return _hold("Проверьте ID магазина и границы периода на листе воронки.", location)
            found = False
            for num, row in sheet.rows[start+1:]:
                values = [row.get(k) for k in cols]
                if all(v in (None, "") for v in values[1:]):
                    continue
                found = True
                ref = f"{location}, строка {num}"
                for name, value in zip((_SKU[market], *_COLUMNS), values):
                    if value is None or not str(value).strip():
                        return _hold(f"Не заполнено поле «{name}».", ref)
                sku, cohort, unit, proof, *counts = values
                sku, cohort = str(sku), str(cohort)
                if unit not in _UNITS or proof != "да":
                    return _hold("Нужны единица unique_users или unique_sessions и подтверждение вложенности «да».", ref)
                if scope is not None and scope != (span, cohort, unit):
                    return _hold("Разные периоды, когорты или единицы: выберите одну воронку.",
                                 next(iter(sources.values())), ref)
                scope = (span, cohort, unit)
                observations = []
                for stage, label, value in zip(STAGES, _NAMES, counts):
                    n = _count(value)
                    if n is None:
                        return _hold(f"«{label}»: нужно целое неотрицательное количество.", ref)
                    observations.append(dict(market=market, store=store, start=begin, end=end,
                                             sku=sku, cohort=cohort, unit=unit,
                                             stage=stage, confirmed=True, count=n))
                if sku in records:
                    if observations != records[sku]:
                        return _hold("Расходятся показатели одного SKU и когорты.", sources[sku], ref)
                    continue
                records[sku], sources[sku] = observations, ref
            if not found:
                return _hold("Не заполнены показатели когорты по SKU.", location)
    if not records:
        return _hold("Нет подтверждённой воронки по SKU: нужны когорта, единица, подтверждение "
                     "вложенности и показатели «Показы → Переходы → Корзина → Заказы → Выкупы». "
                     "Финансовые операции их не заменяют.")
    try:
        if len(records) > 1:
            results = compare_skus(records.values())["by_sku"]
        else:
            results = {sku: calculate_funnel(rows) for sku, rows in records.items()}
    except ValueError:
        return _hold("Проверьте SKU, когорту и вложенность: следующий этап не может быть больше предыдущего.",
                     *sources.values())
    lines = []
    for sku, result in results.items():
        first = result["priority"]
        stages = " → ".join(f"{name}: {result['counts'][stage]}" for stage, name in zip(STAGES, _NAMES))
        rates = []
        for label, step in zip(_NAMES[1:], result["steps"]):
            rate = step["conversion_pct"]
            pct = rate.replace(".", ",") + "%" if rate is not None else "нет базы"
            rates.append(f"{label}: {pct}, отсев {step['lost']}")
        action = ("Наибольший отсев: " + _NAMES[STAGES.index(first["target"])] +
                  f" ({first['lost']}). {first['check']}" if first else "Отсева не зафиксировано.")
        lines.append(f"SKU {sku} · {span} · когорта {cohort} · {_UNITS[unit]}. {stages}. "
                     + "От предыдущего этапа: " + "; ".join(rates) + ". " + action)
    return dict(status="ok", lines=lines, refs=list(sources.values()))

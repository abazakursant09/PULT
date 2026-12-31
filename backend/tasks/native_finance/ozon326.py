"""Read-only Ozon SKU observations from the admitted preview."""
from collections import Counter, defaultdict
from datetime import date, timedelta

from .expense_audit import rub
from .item_bridge import cents
from .owner_profit import booking_field


_FIELDS = ("sales", "qty", "fee", "delivery", "ads")


def _field(label, cache):
    # Repeated service names are local to one document, never cached across shops.
    if not isinstance(label, str):
        return booking_field(label)
    if label not in cache:
        cache[label] = booking_field(label)
    return cache[label]


def _card(sku, title, detail, action, amount=None, status="fact"):
    return dict(sku=sku, title=title, detail=detail, action=action, amount=amount, status=status)


def _sku(value):
    return isinstance(value, str) and bool(value.strip()) and value == value.strip()


def _period(row):
    if not isinstance(row, dict):
        return None
    if not all(type(row.get(k)) is int and 0 <= row[k] <= 10**14 for k in _FIELDS):
        return None
    if not row["sales"] or not row["qty"] or any(row.get(k) for k in ("other", "refunds", "previous", "current")):
        return None
    costs = row["fee"] + row["delivery"] + row["ads"]
    return costs, row["sales"] - costs


def _conflict(sku):
    return _card(sku, "Проверьте данные Ozon",
                 "Повтор, расхождение или неполные данные. Итог по SKU не рассчитан.",
                 "Сверьте периоды, строки начислений и обе формы реализации.", status="hold")


def _unique(rows):
    index = {}
    for row in rows:
        if isinstance(row, dict) and _sku(row.get("sku")):
            sku = row["sku"]
            index[sku] = None if sku in index else row
    return index


def _realization(row):
    if not row or not row.get("refs") or not isinstance(row.get("realization"), str):
        return None
    try:
        value = cents(row["realization"])
        parts = row.get("realizationParts")
        if parts is not None and cents(parts["sales"]) - cents(parts["returns"]) != value:
            return None
        return value
    except (ArithmeticError, ValueError, TypeError, KeyError):
        return None


def _charges(lines):
    # One pass per document, never a scan of all accruals for each SKU.
    sums = defaultdict(lambda: dict.fromkeys(_FIELDS, 0))
    fields = {}
    seen, bad = {}, set()
    for row in lines:
        if not isinstance(row, (list, tuple)) or len(row) < 6:
            return {}
        _, label, sku, qty, amount, line = row[:6]
        if not _sku(sku) or type(line) is not int or line <= 0:
            return {}
        if line in seen:
            bad.update((sku, seen[line]))
        seen[line] = sku
        field = _field(label, fields)
        if not field or type(amount) is not int:
            bad.add(sku)
        elif field == "sales":
            if type(qty) is not int or qty <= 0 or amount <= 0:
                bad.add(sku)
            else:
                totals = sums[sku]
                totals["qty"] += qty
                totals[field] += amount
        elif amount <= 0:
            totals = sums[sku]
            totals[field] -= amount
            if field == "delivery" and amount:
                # The quantity column belongs to sales, not logistics.
                totals["operations"] = totals.get("operations", 0) + 1
            elif field == "delivery":
                totals["unclear"] = True
        else:
            bad.add(sku)
    for sku in bad:
        sums.pop(sku, None)
    return sums


def _comparable(documents, periods):
    if not documents or len(documents) != 2:
        return False
    spans = []
    for doc in documents:
        days = doc.get("days")
        if type(days) is not int or not 1 <= days <= 31:
            return False
        try:
            start = date.fromisoformat(doc["month"])
            end = start + timedelta(days=days - 1)
        except (ValueError, TypeError, OverflowError, KeyError):
            return False
        spans.append(f"{start}/{end}")
    return (documents[0]["days"] == documents[1]["days"]
            and spans[0][-10:] < spans[1][:10] and (not periods or list(periods) == spans))


def _delivery(controls, sku, comparable):
    if not comparable:
        return "Для разбора доставки нужны строки за два сверенных периода равной длины."
    a, b = (control.get(sku) for control in controls)
    if any(not row or row.get("unclear") or not row.get("operations") for row in (a, b)):
        return "Не подтверждены платные операции логистики за оба периода. Выкупы их не заменяют."
    n, m = a["operations"], b["operations"]
    x, y = a["delivery"], b["delivery"]
    # Round the volume effect once; the remainder preserves the exact change.
    volume = (2 * abs(m - n) * x + n) // (2 * n)
    if m < n:
        volume = -volume
    old_avg = (2 * x + n) // (2 * n)
    new_avg = (2 * y + m) // (2 * m)
    return (f"Логистика {rub(x)} → {rub(y)}: изменение {rub(y - x)}. "
            f"Число списаний {n} → {m}: эффект {rub(volume)} по прежней средней. "
            f"Средняя стоимость {rub(old_avg)} → {rub(new_avg)}: "
            f"эффект {rub(y - x - volume)}. Это строки начислений, не выкупы и не тариф.")


def _booked(items, periods, basis, documents):
    labels = ("Прошлый период", "Текущий период")
    if (isinstance(periods, (list, tuple)) and len(periods) == 2
            and all(_sku(p) for p in periods) and periods[0] < periods[1]):
        labels = periods
    elif periods:
        yield _conflict("")
        return
    controls = []
    if documents is not None:
        if (not isinstance(documents, list) or len(documents) != 2
                or not all(isinstance(d, dict) and _sku(d.get("month")) and
                           isinstance(d.get("result"), list) for d in documents)
                or documents[0]["month"] >= documents[1]["month"]
                or (periods and any(not p.startswith(d["month"]) for p, d in zip(periods, documents)))):
            yield _conflict("")
            return
        controls = [_charges(d["result"]) for d in documents]
    comparable = _comparable(documents, periods)
    forms = _unique(basis.get("rows") or [])
    month = basis.get("period")
    months = [p[:7] for p in periods] if periods else [d["month"][:7] for d in documents or []]
    form_index = months.index(month) if months.count(month) == 1 else None
    for sku, item in _unique(items).items():
        pair = item and item.get("pair")
        if (not item or item.get("direct") is not True or item.get("net")
                or not isinstance(pair, (list, tuple)) or len(pair) != 2):
            yield _conflict(sku)
            continue
        old, new = map(_period, pair)
        if old is None or new is None or any(
                sku not in control or any(control[sku][k] != data[k] for k in _FIELDS)
                for control, data in zip(controls, pair)):
            yield _conflict(sku)
            continue
        if sku in forms:
            form = forms[sku]
            if (form_index is None or _realization(form) != pair[form_index]["sales"]
                    or (form.get("retainedUnits") is not None and
                        form["retainedUnits"] != pair[form_index]["qty"])):
                yield _conflict(sku)
                continue
        a, b = pair
        costs, result = new
        sales_text, costs_text, result_text = rub(b["sales"]), rub(costs), rub(result)
        yield _card(sku, "Реализация по начислениям Ozon",
                    f"{labels[1]}: {sales_text}, {b['qty']} ед. отчёта.",
                    "Сверьте выкупы и возвраты отдельно.", b["sales"])
        yield _card(sku, "Прямые расходы Ozon",
                    f"{labels[1]}: комиссия {rub(b['fee'])}, логистика {rub(b['delivery'])}, "
                    f"оплата за клик {rub(b['ads'])}. " + _delivery(controls, sku, comparable),
                    "Сверьте общие списания отдельно, не распределяйте их по обороту.", costs)
        yield _card(sku, "Результат до себестоимости",
                    f"{sales_text} − {costs_text} = {result_text}. Это не чистая прибыль.",
                    "Проверьте себестоимость, возвраты и расходы вне прямых строк.", result)
        yield _card(sku, "Изменение результата по начислениям",
                    f"{labels[0]} → {labels[1]}: {rub(old[1])} → {result_text}. "
                    f"Реализация {rub(a['sales'])} → {sales_text}, расходы {rub(old[0])} → {costs_text}.",
                    "Сравните объём и длительность периодов: суммы не пересчитаны на день.",
                    result - old[1], "check")


def _partial(basis, documents, periods):
    forms = _unique(basis.get("rows") or [])
    period = basis.get("period")
    for sku, row in forms.items():
        value = _realization(row)
        if value is None or not _sku(period):
            yield _conflict(sku)
            continue
        yield _card(sku, "Реализация по двум формам Ozon",
                    f"{period}: {rub(value)}. Это не итог после расходов.",
                    "Сверьте начисления того же магазина и месяца.", value)

    if not isinstance(documents, list) or len(documents) != 2:
        return
    prior, latest = documents
    if not all(isinstance(d, dict) and _sku(d.get("month")) for d in documents) or prior["month"] >= latest["month"]:
        return
    lines = latest.get("result") or []
    numbered = [r for r in lines if isinstance(r, (list, tuple)) and len(r) >= 6 and type(r[5]) is int]
    repeats = Counter(r[5] for r in numbered)
    comparable = _comparable(documents, periods)
    controls = [_charges(d.get("result") or []) for d in documents] if comparable else []
    explained = set()
    fields = {}
    for _, label, sku, qty, amount, line, *_ in numbered:
        field = _field(label, fields)
        if not _sku(sku) or not field or line <= 0 or repeats[line] != 1 or type(amount) is not int:
            continue
        if field == "sales":
            if sku in forms or amount <= 0 or type(qty) is not int or qty <= 0:
                continue
        elif amount >= 0:
            continue
        detail = f"{latest['month'][:7]}, строка {line}: {label} · {rub(amount)}."
        action = "Сверьте заказ и основание начисления. Строка со знаком отчёта, не итог по SKU."
        if field == "delivery" and sku not in explained:
            # Keep the source line stable for the duplicate-charge checker.
            action = _delivery(controls, sku, comparable) + " Сопоставьте ID начислений и маршрут в детализации. Не прибавляйте строку к итогу повторно."
            explained.add(sku)
        yield _card(sku, "Отдельная строка начислений Ozon", detail, action, amount)


def extract(view) -> list[dict]:
    if not isinstance(view, dict):
        return []
    intake = view.get("intake") or {}
    if intake.get("market") != "ozon":
        return []
    comparison = view.get("comparison") or {}
    basis = view.get("skuBasis") or {}
    booked = comparison.get("bookedSku")
    if booked and not comparison.get("skuIssues"):
        source = _booked(booked, intake.get("periods"), basis, comparison.get("reference388"))
    else:
        source = _partial(basis, comparison.get("reference388"), intake.get("periods"))
    cards = list(source)
    if cards or comparison or basis:
        cards.append(_card("", "Ограничения расчёта Ozon",
                           "Начисления и реализация не складываются. Возвраты, общие расходы и закупка "
                           "не подтверждены этим расчётом.",
                           "Сверьте обе формы реализации, начисления и себестоимость за тот же месяц.",
                           status="hold"))
    return cards

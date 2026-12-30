"""Вклад по отдельному подтверждённому реестру R4. Суммы в копейках."""
from collections import defaultdict
from datetime import date, timedelta


ARTICLES = ("Продажи", "Возвраты", "Комиссия", "Логистика", "Прочие переменные")


def _require(ok):
    if not ok:
        raise ValueError


def _text(x):
    _require(isinstance(x, str) and x and x.strip() == x)
    return x


def _int(x):
    _require(type(x) is int)
    return x


def _money(n):
    return (
        ("-" if n < 0 else "") + f"{abs(n)//100:,}".replace(",", " ") + f",{abs(n)%100:02d} ₽"
    )


def _line(label, amount, refs, detail):
    return dict(label=label, amount=_money(amount), refs=sorted(set(refs)), detail=detail)


def _section(key, title, period, note, action, lines):
    return dict(key="margin-" + key, title=title, period=period, note=note,
                action=action, lines=lines)


def _periods(preview):
    periods = sorted(preview["intake"]["periods"])
    _require(len(periods) == 2)
    spans = []
    for period in periods:
        start, end = map(date.fromisoformat, period.split("/"))
        _require(start <= end)
        spans.append((start, end))
    (a, b), (c, d) = spans
    _require(b + timedelta(days=1) == c)
    _require(b-a == d-c or (a.day == c.day == (d+timedelta(days=1)).day == 1
                            and (d.year-a.year)*12+d.month-a.month == 1))
    return periods


def _ledger(evidence):
    products = evidence["products"]
    _require(isinstance(products, dict) and products and evidence["comparable"] is True)
    expected = {}
    totals = {}
    sources = defaultdict(list)
    for sku, product in products.items():
        _text(sku)
        _text(product["group"])
        _require(product["unit"] in ("штука", "пара", "комплект"))
        _require(product["basis"] in ("до комиссии", "после комиссии"))
        for period in (0, 1):
            control = product["controls"][period]
            _require(set(control) == set(ARTICLES) and len(product["controls"]) == 2)
            for article, check in control.items():
                key = period, sku, article
                sources[period, sku].append(_text(check["source"]))
                totals[key] = _int(check["total"])
                _require(isinstance(check["ids"], list))
                for oid in check["ids"]:
                    _require(_text(oid) not in expected)
                    expected[oid] = key

    rows = {}
    for row in evidence["rows"]:
        oid = _text(row["id"])
        _require((_int(row["period"]), row["sku"], row["article"]) == expected[oid])
        _int(row["amount"])
        _text(row["source"])
        if row["article"] in ARTICLES[:2]:
            _require(_int(row["qty"]) > 0)
        if row["article"] == "Продажи":
            _require(_int(row["price"]) >= 0 and row["amount"] == row["qty"] * row["price"])
            if row.get("cost") is not None:
                _require(_int(row["cost"]) >= 0)
                _text(row["costSource"])
        _require(rows.setdefault(oid, row) == row)
    _require(rows.keys() == expected.keys())

    costs = defaultdict(int)
    returned = defaultdict(int)
    details = defaultdict(list)
    for oid, row in rows.items():
        period, sku, article = key = expected[oid]
        totals[key] -= row["amount"]
        refs = sources[period, sku]
        refs.append(row["source"])
        if article not in ARTICLES[:2]:
            continue
        sale = row
        qty = row["qty"]
        if article == "Возвраты":
            sale = rows[row["sale"]]
            _require(sale["article"] == "Продажи" and sale["sku"] == sku
                     and sale["period"] <= period)
            returned[row["sale"]] += qty
            _require(returned[row["sale"]] <= sale["qty"])
            _require(row["amount"] == -qty * sale["price"])
            refs.append(sale["source"])
            qty = -qty
        cost = sale.get("cost")
        if cost is not None:
            refs.append(sale["costSource"])
        if costs[period, sku] is not None:
            costs[period, sku] = None if cost is None else costs[period, sku] + qty * cost
        details[period, sku].append(
            f"{article}: {abs(qty)} × {_money(sale['price'])}; "
            + ("себестоимость не указана" if cost is None else f"себестоимость единицы {_money(cost)}"))
    _require(not any(totals.values()))
    return costs, sources, details


def _build(preview, evidence):
    periods = _periods(preview)
    costs, sources, details = _ledger(evidence)
    products = evidence["products"]
    result = []
    history = []
    for i, period in enumerate(periods):
        sku_lines, expenses, cost_lines = [], [], []
        groups = defaultdict(int)
        refs = defaultdict(list)
        members = defaultdict(list)
        complete = all(costs[i, sku] is not None for sku in products)
        basis = "после себестоимости" if complete else "до себестоимости"
        for sku, product in products.items():
            group = product["group"]
            src = sources[i, sku]
            refs[group].extend(src)
            members[group].append(sku)
            sales, refunds, commission, delivery, other = (
                product["controls"][i][a]["total"] for a in ARTICLES)
            net = product["basis"] == "после комиссии"
            charge = delivery + other + (0 if net else commission)
            expenses.append(_line(sku, charge, src,
                f"Комиссия {_money(commission)} ({'уже учтена' if net else 'вычитается'}), "
                f"логистика {_money(delivery)}, прочие {_money(other)}."))
            cost = costs[i, sku]
            if cost is not None:
                cost_lines.append(_line(f"{sku} · {product['unit']}", cost, src,
                    "; ".join(details[i, sku]) or "Нет продаж и возвратов."))
            value = sales + refunds - charge - (cost if complete else 0)
            groups[group] += value
            sku_lines.append(_line(f"{sku} · {group}", value, src,
                f"Продажи {_money(sales)} {product['basis']}, возвраты {_money(refunds)}, "
                f"расходы к вычету {_money(charge)}. " + "; ".join(details[i, sku])))
        history.append((groups, refs, complete))
        suffix = "-current" if i else "-previous"
        result.extend([
            _section("expenses"+suffix, "Переменные расходы к вычету", period,
                     "Сторно уменьшает расход.", "Сверьте статьи по товарам.", expenses),
            _section("cost"+suffix, "Себестоимость проданного", period,
                     "Возврат восстанавливает стоимость исходной продажи." if complete else
                     "Нет полной себестоимости. Общий вычет не рассчитан.",
                     "Проверьте цену за единицу продажи.", cost_lines if complete else []),
            _section("sku"+suffix, "Вклад товаров "+basis, period,
                     "Это не чистая прибыль. Возвраты по цене исходной продажи.",
                     "Проверьте товары с отрицательным вкладом.", sku_lines),
            _section("group"+suffix, "Вклад групп "+basis, period,
                     "Сумма вкладов товаров группы.", "Сравните группы.",
                     [_line(g, v, refs[g], ", ".join(members[g])) for g, v in groups.items()]),
        ])
        if i:
            split = []
            for label, sign in (("Прибыльные группы", 1), ("Убыточные группы", -1)):
                names = [g for g in groups if groups[g]*sign > 0]
                if names:
                    split.append(_line(label, sum(groups[g] for g in names),
                                       [r for g in names for r in refs[g]], ", ".join(names)))
            split.append(_line("Итого", sum(groups.values()), sum(refs.values(), []),
                               "С учётом всех групп, включая нулевые."))
            result.append(_section("balance", "Вклад групп по знаку", period,
                "Расчёт "+basis+".", "Проверьте причины потерь.", split))
    (before, old_refs, old_complete), (after, new_refs, new_complete) = history
    comparable = old_complete == new_complete
    result.append(_section("change", "Изменение вклада групп", " → ".join(periods),
        "Текущий минус предыдущий, "+basis+"." if comparable else
        "Разная полнота себестоимости. Сравнение недоступно.",
        "Сверьте состав расходов и себестоимость.",
        [_line(g, after[g]-before[g], old_refs[g]+new_refs[g],
               f"Было {_money(before[g])}, стало {_money(after[g])}.")
         for g in before] if comparable else []))
    return result


def sections(preview: dict, evidence: dict) -> list[dict]:
    try:
        return _build(preview, evidence)
    except (ValueError, KeyError, TypeError, IndexError, AttributeError, OverflowError):
        return [_section("hold", "Вклад товаров и групп", "Периоды требуют проверки",
                         "Не подтверждены сопоставимость периодов или полнота реестра R4.",
                         "Сверьте состав товаров, номера и суммы операций, дубли и исходные продажи.", [])]

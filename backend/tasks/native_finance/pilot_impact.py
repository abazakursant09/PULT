"""Read-only projections of externally verified evidence. Amounts in kopecks."""
from collections import defaultdict
from decimal import Decimal

from .financial_rules import money


def rub(n):
    return money(Decimal(n).scaleb(-2))


def need(ok):
    if not ok:
        raise ValueError("Недостаточно подтверждений")


def number(row, key):
    n = row[key]
    need(type(n) is int and n >= 0)
    return n


def name(row, key):
    value = row[key]
    need(isinstance(value, str) and value.strip())
    return value.strip()


def source(row):
    need(row["verified"] is True)
    return name(row, "source")


def unique(rows):
    by_id = {}
    for row in rows:
        need(by_id.setdefault(name(row, "id"), row) == row)
    need(by_id)
    return list(by_id.values())


def line(label, amount, refs, detail):
    return dict(label=label, amount=rub(amount), refs=list(dict.fromkeys(refs)), detail=detail)


def shipping(e, mode):
    book = e["shipping"]
    control = source(book)
    groups = defaultdict(list)
    total = 0
    sales = set()
    for r in unique(book["rows"]):
        sku, sale = name(r, "sku"), name(r, "sale")
        need(sale not in sales)
        sales.add(sale)
        direct, back = number(r, "direct"), number(r, "back")
        net = direct + back - number(r, "reversal")
        need(net >= 0 and type(r["returned"]) is bool)
        total += net
        refs = [control, source(r)]
        if mode == "sku":
            key = sku
        elif not r["returned"]:
            continue
        elif mode == "returns":
            key = f"{sku} · возврат по позиции {sale}"
        else:
            refs.append(name(r, "reasonSource"))
            key = f"{sku} · {name(r, 'reason')}"
        groups[key].append((r, net, refs))
    need(total == number(book, "total"))
    for key, items in groups.items():
        count = len(items)
        if mode == "repeat" and count < 2:
            continue
        detail = f"Позиций: {count}. " + " + ".join(
            f"{title}: {rub(sum(r[k] for r, _, _ in items))}"
            for k, title in (("direct", "доставка"), ("back", "обратно")))
        detail += f" − сторно: {rub(sum(r['reversal'] for r, _, _ in items))}."
        if mode == "repeat":
            detail += " Мера: " + name(items[0][0], "measure")
        yield line(key, sum(n for _, n, _ in items),
                   [s for _, _, refs in items for s in refs], detail)


def ads(e):
    seen = set()
    for c in unique(e["campaigns"]):
        refs = [source(c), name(c, "controlSource")]
        spend = number(c, "spend")
        need(spend == number(c, "control"))
        result = -spend
        rows = unique(c["purchases"])
        for r in rows:
            refs.append(source(r))
            keys = {("позиция", name(r, "id")), ("начисление", name(r, "charge"))}
            need(not keys & seen)
            seen.update(keys)
            result += number(r, "revenue") - number(r, "expenses") - number(r, "cost")
        yield line("Кампания " + c["id"], result, refs,
                   f"Связанных выкупов после возвратов на {name(c, 'cutoff')}: {len(rows)}. "
                   f"После себестоимости и расходов; реклама {rub(spend)} вычтена один раз.")


def discounts(e):
    d = e["discount"]
    refs = [source(d)]
    sku = name(d, "sku")
    values = {}
    for key, label in (("seller", "Продавец"), ("market", "Площадка"), ("fee", "Плата за участие")):
        part = d.get(key)
        if not part:
            continue
        ref = source(part)
        amount = number(part, "gross") - number(part, "reversal")
        if amount != number(part, "control"):
            continue
        refs.append(ref)
        values[key] = amount
        yield line(f"{sku} · {label}", amount, [refs[0], ref],
                   f"Начислено {rub(part['gross'])}, сторно {rub(part['reversal'])}.")
    if (len(values) == 3 and d.get("compensation") in ("sale", "charges")
            and number(d, "base") - number(d, "paid") == values["seller"] + values["market"]):
        yield line("Изменение результата · " + sku, -values["seller"] - values["fee"], refs,
                   "При том же объёме и расходах. Компенсация площадки учтена один раз.")


COSTS = dict(commission="Комиссия", delivery="Прямая доставка", back="Обратная доставка",
             refunds="Возвраты денег", other="Прочие расходы")


def balance(r):
    return number(r, "gross") + number(r, "support") - sum(number(r, k) for k in COSTS)


def checked(e):
    p, f = e["plan"], e["fact"]
    refs = [source(p), source(f), name(f, "controlSource")]
    for k in ("sku", "promo"):
        need(name(p, k) == name(f, k))
    need(name(f, "cutoff") and balance(f) == number(f, "credit") - number(f, "debit"))
    need(number(p, "qty") * number(p, "price") == number(p, "gross"))
    need(number(f, "qty") > 0)
    return p, f, refs


def comparison(e):
    p, f, refs = checked(e)
    detail = f"{p['sku']} · {p['promo']}. Возвраты по {f['cutoff']}. До себестоимости."
    yield line("План", balance(p), refs, detail)
    yield line("Факт", balance(f), refs, detail)
    yield line("Факт минус план", balance(f) - balance(p), refs, detail)
    yield line("Количество", (f["qty"] - p["qty"]) * p["price"], refs,
               f"До возвратов: {p['qty']} → {f['qty']} по плановой цене {rub(p['price'])}.")
    yield line("Цена", f["gross"] - f["qty"] * p["price"], refs, "На фактическом объёме.")
    for k, label in COSTS.items():
        yield line(label, p[k] - f[k], refs, f"Расход: {rub(p[k])} → {rub(f[k])}.")
    yield line("Поддержка", f["support"] - p["support"], refs, "Изменение денежной компенсации.")


def scenario(e):
    _, f, refs = checked(e)
    s = e["offer"]
    refs.append(source(s))
    need(name(s, "sku") == f["sku"] and name(s, "previous") == f["promo"])
    price, qty, stock, cap, rate, fixed = (
        number(s, k) for k in ("price", "qty", "stock", "cap", "bps", "fixed"))
    need(0 < qty <= stock and 0 < price <= cap and rate < 10000 and s["basis"] == "price")
    unit = number(s, "cost") + number(s, "expenses") + number(s, "returns") - number(s, "support")
    margin = price - (price * rate + 9999) // 10000 - unit
    required = max(0, unit + (fixed + qty - 1) // qty)
    floor = (required * 10000 + 9999 - rate) // (10000 - rate)
    target = qty * margin - fixed
    threshold = str((fixed + margin - 1) // margin) if margin > 0 else "нет положительного вклада"
    past = balance(f) - number(f, "cost")
    same = f["gross"] == price * f["qty"]
    if target > 0 and (not same or past >= 0 or s.get("changed") is True):
        decision = "Повторить" if same else "Изменить цену"
    elif (cap - (cap * rate + 9999) // 10000 - unit) * stock < fixed:
        decision = "Исключить из этой акции"
    else:
        decision = "Перепроверить условия"
    detail = (f"{s['sku']} · {name(s, 'promo')}. При {qty} выкупах, запас {stock}, "
              f"потолок {rub(cap)}. Порог выкупов при {rub(price)}: {threshold}.")
    yield line("Цена безубыточности", floor, refs, detail)
    yield line(decision + " · результат сценария", target, refs,
               f"Вклад за выкуп {rub(margin)} × {qty} − разово {rub(fixed)}. {detail}")


def followup(e):
    d, a = e["decision"], e["after"]
    refs = [source(d), source(a), name(a, "controlSource")]
    for k in ("id", "promo", "sku", "period"):
        need(name(d, k) == name(a, k))
    detail = f"{d['sku']} · {d['promo']}, {d['period']}. Срез: {name(a, 'cutoff')}."
    if d["kind"] == "exclude":
        need(a["participated"] is False and number(a, "operations") == number(a, "control") == 0)
        yield line("Участия и списаний нет", 0, refs, detail + " Это не сумма экономии.")
        return
    need(d["kind"] == "enter" and number(a, "price") == number(d, "price") > 0)
    qty = number(a, "qty") - number(a, "returned")
    need(qty >= 0 and a["gross"] == a["price"] * a["qty"])
    result = balance(a) - number(a, "cost")
    need(result == number(a, "credit") - number(a, "debit"))
    target = number(d, "target")
    yield line("Отклонение от зафиксированной цели", result - target, refs,
               f"{detail} Выкупы после возвратов: {number(d, 'qty')} → {qty}. "
               f"Цель {rub(target)}, факт после себестоимости {rub(result)}.")


CARDS = (
    ("sku", "Логистика по SKU", "Доставка за вычетом сторно.", "Сверьте позиции и итог доставки."),
    ("returns", "Логистика возвратов", "Часть логистики по SKU, не дополнительный расход.", "Проверьте связь с продажей и сторно."),
    ("reasons", "Причины возвратов", "Расход по указанной в реестре причине.", "Проверьте причину по каждой позиции."),
    ("repeat", "Повторные причины и меры", "От двух разных позиций одного SKU за период.", "Проверьте меру на следующей партии."),
    ("ads", "Реклама и связанные выкупы", "Связь не доказывает прирост спроса.", "Сверьте выкупы и расход кампании."),
    ("discount", "Кто оплатил скидку", "Только подтверждённые денежные доли.", "Сверьте плательщиков, плату и компенсацию."),
    ("plan", "Акция: план и факт", "Вклады объясняют разницу до себестоимости.", "Сверьте связь с акцией и возвраты."),
    ("price", "Порог цены и решение", "Сценарий, не прогноз спроса.", "Проверьте запас, ставку и объём для указанной цены."),
    ("effect", "Проверка решения", "Отклонение от цели не доказывает эффект акции.", "Сверьте решение с новым периодом и поздними возвратами."),
)


def sections(preview: dict, evidence: dict) -> list[dict]:
    period = evidence.get("period") or (preview.get("logisticsGrowth") or {}).get("period")
    result = []
    handlers = dict(ads=ads, discount=discounts, plan=comparison, price=scenario, effect=followup)
    for key, title, note, action in CARDS:
        window = period
        try:
            if key == "price":
                window = name(evidence["offer"], "promo") + " · условия следующей акции"
            if key == "effect":
                window = name(evidence["decision"], "period")
            need(isinstance(window, str) and window.strip())
            lines = list(handlers[key](evidence) if key in handlers else shipping(evidence, key))
        except (KeyError, ValueError, TypeError, AttributeError):
            lines = []
        if not lines:
            note = "Нет подтверждённых данных для расчёта. " + note
        result.append(dict(key="impact-" + key, title=title, note=note, action=action,
                           period=window if isinstance(window, str) else "", lines=lines))
    return result

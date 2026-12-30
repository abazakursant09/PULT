"""Read-only capital scenarios over a reviewed ownerPlan. Money in kopecks."""
from datetime import date, timedelta


def _money(value):
    whole, cents = divmod(abs(value), 100)
    rubles = f"{whole:,}".replace(",", " ")
    return ("-" if value < 0 else "") + f"{rubles},{cents:02d} ₽"


def _line(label, amount, detail, *refs):
    return dict(label=label, amount=_money(amount), refs=list(dict.fromkeys(refs)), detail=detail)


def _section(key, title, note, action, period, lines):
    return dict(key="capital-" + key, title=title, note=note, action=action,
                period=period, lines=lines)


def _check(ok):
    if not ok:
        raise ValueError


def _source(record):
    value = record["source"]
    _check(isinstance(value, str) and value.strip())
    return value


def _int(value, minimum=None):
    _check(type(value) is int and (minimum is None or value >= minimum))
    return value


def _scenario(rows, terms):
    shortage, risk, returns = [], [], []
    for row in rows:
        sku, qty = row["sku"], _int(row["qty"], 0)
        label = f'{row["localSku"]} · общий SKU {sku}'
        cost, effect = int(row["spend"]), int(row["effect"])
        missing = _int(row["need"], qty) - qty
        terms_row = terms[sku]
        refs = (_source(row), _source(terms_row))
        margin = _int(terms_row["margin"])
        shortage.append(_line(label, missing * max(margin, 0),
            f'Спрос {row["expected"]} шт., остаток {row["available"]}, в пути {row["inbound"]}, '
            f'в плане {qty}. Не покрыто {missing} шт. Вклад на штуку {_money(margin)}. '
            + row["reason"], *refs))
        if not qty:
            continue
        _check(cost > 0 and 0 < effect <= margin * qty)
        lost = min(qty, max(0, row["worstError"] - missing))
        risk.append(_line(label, effect - lost * margin,
            f'Если спрос ниже на {row["worstError"]} шт. (худшая абсолютная ошибка), '
            f'из партии не продадутся {lost} шт. Расход на отправку сохраняется.', *refs))
        returns.append(_line(label, effect,
            f'Партия {qty} шт., вложение {_money(cost)}, вклад на вложенные средства '
            f'{100 * effect / cost:.2f} % за цикл.', _source(row)))
    return shortage, risk, returns


def _depletion(rows, daily, start):
    """Before the new purchase; inbound is verified to arrive before the first day."""
    result = []
    for sku, row in rows.items():
        profile = daily[sku]
        days = [_int(n, 0) for n in profile["units"]]
        _check(profile["verified"] is True and profile["start"] == str(start))
        _check(len(days) == 7 and sum(days) == row["expected"])
        stock = row["available"] + row["inbound"]
        status = "Хватит на неделю"
        for offset, units in enumerate(days):
            if stock == 0:
                status = "Нет запаса с " + (start + timedelta(days=offset)).strftime("%d.%m.%Y")
                break
            stock -= units
            if stock <= 0:
                status = "Закончится " + (start + timedelta(days=offset)).strftime("%d.%m.%Y")
                break
        result.append(dict(label=row["localSku"], amount=status,
            detail=f"До новой закупки: {row['available']} шт. в наличии, {row['inbound']} к началу недели. "
            + "Спрос по дням: " + " / ".join(map(str,days)) + " шт.",
            refs=[_source(row), _source(profile)]))
    return result


def _history(batches, rows, cutoff):
    seen, lines = set(), []
    for batch in sorted(batches, key=lambda b: b["closed"]):
        sku, code = batch["sku"], batch["id"]
        closed = date.fromisoformat(batch["closed"])
        _check(code.strip() and code not in seen and closed <= cutoff)
        seen.add(code)
        invested = _int(batch["invested"], 1)
        result = _int(batch["netReceipts"]) - invested
        lines.append(_line(f'{rows[sku]["localSku"]} · партия {code}', result,
            f'Закрыта {closed}. Вложено {_money(invested)}, возврат после прочих затрат '
            f'{_money(batch["netReceipts"])}. Доходность {100 * result / invested:.2f} %.',
            _source(batch)))
    _check(lines)
    return lines


def _cash(cash, rows, start, end):
    opening = _int(cash["opening"], 0)
    reserve = _int(cash["reserve"], 0)
    refs = [_source(cash)]
    events = []
    _check(cash["complete"] is True and isinstance(cash["events"], list))
    ids = set()
    for event in cash["events"]:
        day, value = date.fromisoformat(event["date"]), _int(event["amount"])
        name = event["label"]
        _check(start <= day <= end and value and name.strip()
               and event["id"].strip() and event["id"] not in ids)
        ids.add(event["id"])
        events.append((day, value, name, _source(event)))
    for row in rows.values():
        if row["qty"]:
            events.append((start, -int(row["spend"]), "План · " + row["localSku"], _source(row)))
    lines = [_line("На начало недели", opening, f"Защищённый резерв {_money(reserve)}.", *refs)]
    gaps = []
    for delay in (0, 7):
        balance = low = opening
        first = start if opening < 0 else None
        trough = start
        scheduled = [(day + timedelta(days=delay if value > 0 else 0), value, name, ref)
                     for day, value, name, ref in events]
        for day, value, name, ref in sorted(scheduled):
            if day > end:
                continue
            balance += value
            if balance < low:
                low, trough = balance, day
            if balance < 0 and not first:
                first = day
            if not delay:
                refs.append(ref)
                lines.append(_line(f"{day} · {name}", value, f"После операции {_money(balance)}.", ref, refs[0]))
        if not delay:
            lines.append(_line("На конец недели", balance, "С учётом плана поставок.", *refs))
        label = "Поступления на неделю позже" if delay else "По графику"
        gaps.append(_line(label, max(0, -low),
            f'Первый минус: {first or "нет"}. Минимум {_money(low)} на {trough}. '
            f'Для сохранения резерва не хватает {_money(max(0, reserve-low))}.', *refs))
    return lines, gaps


_ERRORS = (KeyError, ValueError, TypeError, AttributeError, OverflowError)


def sections(preview: dict, evidence: dict) -> list[dict]:
    """One marketplace; never rerun forecasting, allocation or file review."""
    try:
        plan = preview["ownerPlan"]
        market = evidence["market"]
        _check("hold" not in plan and market in ("wb", "ozon", "ym"))
        cutoff = date.fromisoformat(plan["asOf"])
        start, end = cutoff + timedelta(days=1), cutoff + timedelta(days=7)
        selected = [r for r in plan["rows"] if r["market"] == market]
        rows = {r["sku"]: r for r in selected}
        _check(rows and len(rows) == len(selected))
    except _ERRORS:
        return [_section("hold", "Прогноз и капитал", "Нет подтверждённого плана для площадки.",
                         "Сверьте площадку, дату и данные плана.", "Период не подтверждён", [])]
    period = f"{start} — {end}"
    try:
        shortage, risk, returns = _scenario(selected, evidence["terms"])
    except _ERRORS:
        shortage, risk, returns = [], [], []
    try:
        history = _history(evidence["batches"], rows, cutoff)
    except _ERRORS:
        history = []
    try:
        movements, gaps = _cash(evidence["cash"], rows, start, end)
    except _ERRORS:
        movements, gaps = [], []

    missing = "Подтвердите вклад на единицу и источник для каждого SKU."
    no_order = "В плане нет новой партии для этой площадки." if shortage else missing
    depletion = []
    if 'daily' in evidence:
        try:
            depletion = _depletion(rows, evidence['daily'], start)
        except _ERRORS:
            pass
    return ([_section("depletion", "Когда закончится запас", "Оценка при заданном спросе, не обещание даты.",
        "Сверьте дату прихода до исчерпания остатка.", period, depletion)] if depletion else []) + [
        _section("shortage", "Дефицит по SKU", "Возможный недополученный положительный вклад после поставки." if shortage else missing,
                 "Сверьте дату прихода и непокрытый спрос.", period, shortage),
        _section("history", "История партий", "Фактический результат закрытых партий." if history else "Нужны закрытые партии с затратами, возвратом и источником.",
                 "Сравните результат с ожиданиями по SKU.", f"По {cutoff}", history),
        _section("risk", "Риск снижения спроса", "Вклад в стресс-сценарии, не вероятность убытка." if risk else no_order,
                 "Проверьте, можно ли уменьшить партию.", period, risk),
        _section("yield", "Доходность поставки", "Плановый вклад при продаже всей партии, не годовая ставка." if returns else no_order,
                 "Сравните отдачу на вложенный рубль.", period, returns),
        _section("cash", "Движение денег", "План оплачивается в начале недели. Внутри дня сначала расходы." if movements else "Нужны остаток, резерв и полный календарь без оплаты плана.",
                 "Сверьте даты платежей и поступлений.", period, movements),
        _section("gap", "Кассовый разрыв", "Максимальный минус по двум сценариям. Дефицит резерва показан отдельно." if gaps else "Без полного календаря разрыв неизвестен.",
                 "Согласуйте перенос платежей до первого минуса.", period, gaps),
    ]

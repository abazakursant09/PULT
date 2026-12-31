"""WB: one evidence card per SKU, based only on the admitted preview."""
from .expense_audit import rub
from .item_bridge import cents


def _refs(row):
    refs = row.get("refs")
    if not isinstance(refs, (list, tuple)):
        return []
    return [s for s in refs if isinstance(s, str) and s.strip()]


def _index(rows, conflicts):
    index = {}
    for row in rows or ():
        sku = row.get("sku") if isinstance(row, dict) else None
        key = sku.strip() if isinstance(sku, str) else ""
        if not key or key != sku or key in index:
            conflicts.add(key)
        index[key] = row
    return index


def _card(row, period, freight, audit, gaps):
    sku = row["sku"]
    refs = _refs(row)
    if not refs:
        raise ValueError
    goods = cents(row["realization"])
    if audit:
        if (audit.get("period") != period or type(audit.get("amount")) is not int
                or audit["amount"] != goods or type(audit.get("delivery")) is not int
                or audit["delivery"] < 0):
            raise ValueError
        if audit.get("qty") is not None and row.get("retainedUnits") is not None:
            if type(audit["qty"]) is not int or audit["qty"] != row["retainedUnits"]:
                raise ValueError
    detail = [period]
    parts = row.get("realizationParts")
    if parts:
        sales, returns = cents(parts["sales"]), cents(parts["returns"])
        if sales - returns != goods:
            raise ValueError
        detail.append(f"Продажи после комиссии {rub(sales)}, возвраты {rub(returns)}")
    detail.append(f"За товар к перечислению {row['realization']}")
    detail.append("Комиссия WB уже учтена, отражённые возвраты вычтены. Повторно не списывайте")
    missing = []
    units = row.get("retainedUnits")
    if units is not None:
        if type(units) is not int or units <= 0 or row.get("costBlocked"):
            raise ValueError
        detail.append(f"Подтверждено по реализации: {units} ед.")
    else:
        missing.append(row.get("costBlocked") or "Сверьте количество выкупленных единиц.")
        missing.append("Проверьте «Количество» в строках продаж и возвратов детализации WB.")
    balance = None
    if freight and freight.get("status") in ("crossed", "deeper", "reduced", "no-drop"):
        delivery = cents(freight["drag"])
        if (not _refs(freight) or delivery < 0 or cents(freight["before"]) != goods or
                cents(freight["after"]) != goods - delivery):
            raise ValueError
        if "forward" in freight and "reverse" in freight:
            if cents(freight["forward"]) + cents(freight["reverse"]) != delivery:
                raise ValueError
        refs.extend(_refs(freight))
        detail.append("Логистика " + rub(delivery))
        balance = goods - delivery
        if audit:
            if audit["delivery"] != delivery:
                raise ValueError
            for name, value in audit["fees"].items():
                if name not in ("Хранение", "Обработка / приёмка", "Удержания") or type(value) is not int:
                    raise ValueError
                detail.append(f"{name}: {rub(value)}")
                balance -= value
            if audit.get("limited"):
                missing.append("Сверьте распределение расходов WB.")
        else:
            missing.append("Сверьте хранение, обработку и удержания по SKU.")
        if abs(balance) > 2**53 - 1:
            raise ValueError
        detail.append(f"Разница после указанных расходов: {rub(balance)}. Это не прибыль")
    else:
        if freight:
            if freight.get("status") != "partial" or any(k in freight for k in ("before", "after", "drag")):
                raise ValueError
            if _refs(freight):
                refs.extend(_refs(freight))
                for key, label in (("forward", "Прямая доставка"), ("reverse", "Обратная доставка")):
                    if key in freight:
                        detail.append(f"{label} по части строк: {rub(cents(freight[key]))} (не вычтено)")
        detail.append("Логистика и отдельные удержания не вычтены. Это не прибыль")
        missing.append("Сверьте недельную сводку и детализацию WB: нужны SKU, совпадающий Srid, "
                       "уникальный RRD ID, направление и контрольная сумма доставки.")
        if audit:
            missing.append("Восстановите связь расходов с исходными строками логистики.")
    if gaps:
        missing.append("Проверьте отдельно: " + ", ".join(gaps) + ".")
    detail.append("Источники: " + "; ".join(dict.fromkeys(refs)))
    action = " ".join(missing + ["Сверьте себестоимость. Общие расходы магазина не распределены по SKU."])
    # An ordinary statement proves the goods subtotal even without linked fees.
    # An orphan audit, however, must not be silently replaced with a subtotal.
    amount = balance if balance is not None or audit else goods
    title = "Разница по SKU" if balance is not None else "К перечислению за товар до отдельных расходов"
    return dict(sku=sku, title="WB · " + title, detail=". ".join(detail), action=action,
                amount=amount, status="check" if missing else "fact")


def extract(view) -> list[dict]:
    basis = view.get("skuBasis") or {}
    market = (view.get("intake") or {}).get("market")
    rows = basis.get("rows") or []
    if market != "wildberries" and (market or not any(
            "комиссии WB" in r.get("realizationLabel", "") for r in rows)):
        return []
    period = basis.get("period")
    if not period or not rows:
        return [dict(sku="", title="WB · Нет сверенной детализации", amount=None, status="hold",
                     detail=basis.get("note") or "Не подтверждены начисления по SKU за период.",
                     action="Загрузите недельную сводку WB и соответствующие детализации.")]
    logistics = view.get("skuLogistics") or {}
    audit = view.get("itemAudit") or {}
    # Index all three sources before emitting even the first card: a later
    # duplicate invalidates that SKU, not the rest of the statement.
    conflicts = set()
    unique = _index(rows, conflicts)
    charges = _index(audit.get("items"), conflicts)
    freight = _index(logistics.get("rows"), conflicts)
    owner = audit.get("owner") or {}
    gaps = owner.get("gaps") or []
    if logistics.get("period") != period:
        conflicts.update(freight)
    if owner.get("period", period) != period:
        conflicts.update(charges)
    result = []
    for sku, row in unique.items():
        try:
            if sku in conflicts:
                raise ValueError
            result.append(_card(row, period, freight.get(sku), charges.get(sku), gaps))
        except (KeyError, ValueError, ArithmeticError, TypeError, AttributeError):
            result.append(dict(sku=sku if isinstance(sku, str) else "", status="hold", amount=None,
                               title="WB · Нужна сверка строк", detail="Нет однозначной связи сумм с детализацией.",
                               action="Проверьте SKU, повторы, ссылки и суммы за один период."))
    return result

"""Observed promotion funding from original Ozon realization reports."""
from decimal import Decimal
from types import SimpleNamespace
from . import explain_ozon as realization
from .model import headers, money as source_money, norm
from .ozon_sku_report import _shop_id
from .xlsx import ReportError


_CASH = "Доплата за счёт Ozon"
_POINTS = "Баллы за скидки"
_BLOCKS = ("Реализовано", "Возвращено клиентом")
_ACTION = "Откройте месячный отчёт о реализации Ozon за нужный месяц и проверьте колонки продаж и возвратов."


def _row(label, action, refs=(), **amounts):
    return dict(label=label, payer="market" if "market" in amounts else "unknown",
                refs=list(refs), action=action, **amounts)


def _format_cents(cents):
    whole, fraction = divmod(abs(cents), 100)
    return ("−" if cents < 0 else "") + f"{whole:,}".replace(",", "\u202f") + f",{fraction:02}"


def _component(sheet, label, shop):
    """Project one documented column pair onto exactly the reconciled detail rows."""
    ozon = realization.ozon
    for i, (n, top) in enumerate(sheet.rows[:39]):
        if i + 1 >= len(sheet.rows) or sheet.rows[i + 1][0] != n + 1:
            continue
        bottom = sheet.rows[i + 1][1]
        base = headers(bottom, (ozon._SALES, ozon._RETURNS))
        keys = headers(top, (ozon._SKU, "Артикул", "Название товара"))
        if (base and keys
                and tuple(norm(top.get(c)) for c in base.values()) == tuple(map(norm, _BLOCKS))):
            break
    else:
        return None

    if _shop_id(SimpleNamespace(rows=sheet.rows[:i])) != shop:
        return None  # Only report metadata can identify the shop.
    starts = list(base.values())
    # Realization's lower headers must belong to these exact upper blocks,
    # not to a neighbouring block such as "Отправление".
    cols = []
    for block, start in zip(_BLOCKS, starts, strict=True):
        if sum(norm(v) == norm(block) for v in top.values()) != 1:
            return None
        stop = min((c for c, v in top.items() if c > start and v not in (None, "")), default=max(bottom) + 1)
        matches = [c for c, v in bottom.items() if start < c < stop and norm(v) == norm(label)]
        if len(matches) != 1:
            return None
        cols.append(matches[0])

    def cents(value):
        parsed = source_money(value)  # No blank default or sign normalization.
        if parsed < 0 or (isinstance(value, Decimal) and value != parsed):
            raise ReportError("Неподтверждённое значение колонки скидок.")
        return int(parsed * 100)

    operations = []
    ozon.reconcile(sheet, operations=operations)
    if not operations:
        return None
    try:
        totals = [sum(cents(row.get(c)) for _, _, _, _, row in operations) for c in cols]
        # If printed, a component subtotal must close independently on each side.
        last = operations[-1][0]
        detail = sheet.rows[i + 2:]
        footer_no, footer = next(((rn, row) for rn, row in detail if rn > last
                                  and any(row.get(c) not in (None, "") for c in starts)), (None, {}))
        for col, total in zip(cols, totals, strict=True):
            if footer.get(col) not in (None, "") and cents(footer[col]) != total:
                return None
        covered = {n for n, *_ in operations} | {footer_no}
        for rn, row in detail:
            if rn in covered or all(row.get(c) in (None, "") for c in cols):
                continue
            numbered_header = (rn == detail[0][0] and row.get(1) in (None, "") and
                               all(str(row.get(c)) == str(c - 1) for c in (keys[ozon._SKU], *starts)) and
                               all(row.get(c) in (None, "") or str(row[c]) == str(c - 1) for c in cols))
            if not numbered_header:
                return None
    except ReportError:
        return None
    first = operations[0][0]
    span = str(first) if first == last else f"{first}–{last}"
    refs = [f"Месячный отчёт о реализации Ozon · «{block}» / «{label}», "
            f"столбец {col}, строки {span}" for block, col in zip(_BLOCKS, cols, strict=True)]
    return totals[0] - totals[1], refs


def ozon_promo_funding(groups, monthly_sheets, blocked):
    """Use only the already admitted realization forms."""
    rows = []
    note = ("Только отдельные компоненты отчёта. Баллы уменьшают комиссию, не являются "
            "денежной доплатой и не прибавляются к выплате повторно.")

    for period in sorted(groups.keys() | blocked):
        scope = f"Ozon · {period}"
        if period in blocked:
            rows.append(_row(f"{scope} · спорный отчёт", "Оставьте одну сверенную версию каждой формы за месяц."))
            continue
        monthly = groups[period].get(realization._MONTHLY)
        if not monthly or not monthly[1]:
            rows.append(_row(f"{scope} · финансирование скидок не подтверждено",
                             "Добавьте месячный отчёт с однозначным ID магазина."))
            continue
        scope += " · весь отчёт одного магазина"
        # The official sales-report guide documents cash top-ups in the
        # pre-Oct-2023 layout and discount points in the later layout.
        cash_layout = period < "2023-10"
        label = _CASH if cash_layout else _POINTS
        sheet = monthly_sheets.get(period)
        if sheet is not None:
            component = _component(sheet, label, monthly[1])
            if component is not None:
                net, refs = component
                if cash_layout:
                    rows.append(_row(f"{scope} · скидка за счёт Ozon, нетто",
                                     "Продажи минус возвраты. Не прибавляйте к итоговой выплате повторно.",
                                     refs, market=_format_cents(net) + "\u00a0₽"))
                else:
                    rows.append(_row(f"{scope} · баллы за скидки, нетто: {_format_cents(net)}",
                                     "Это зачёт комиссии, не рубли и не доказательство суммы скидки продавца.", refs))
            else:
                rows.append(_row(f"{scope} · «{label}» не подтверждены", _ACTION))
        missing = "сумма скидки продавца не подтверждена" if cash_layout else "денежные доли Ozon и продавца не подтверждены"
        rows.append(_row(f"{scope} · {missing}",
                         "Нужен отдельный источник с прямой суммой скидки; не выводите её из цен."))

    if not rows:
        rows.append(_row("Ozon · финансирование скидок не подтверждено", _ACTION))
    return dict(note=note, action=_ACTION, rows=rows)

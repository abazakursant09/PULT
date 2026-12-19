"""Post-binding YM return evidence; verified on synthetic forms only."""
from collections import defaultdict
from hashlib import sha256
import json

from . import yandex as ym
from .explain_ym import _buyer_refs, _rub
from .note_ym import _order_items
from .sku_basis_ym import _BUYER, _RETURN, _transactions
from .xlsx import ReportError


_STOCK_GAP = ("Связь возврата с платежом покупателя подтверждена. Формы не подтверждают точную "
              "дату продажи и число возвращённых единиц; «Передано в доставку» не подтверждает продажу.")
_LINK_GAP = "Не подтверждена связь возврата с исходным платежом по точным реквизитам двух форм."
_CAP_GAP = "Сумма возвратов с этими реквизитами в загруженных месяцах превышает исходный платёж покупателя."
_MOVEMENT_LABEL = "Движение по отчёту «О платежах»: возврат платежа покупателя (привязка не подтверждена)"
_LINKED_LABEL = "Возврат платежа покупателя (связан с исходным платежом)"
_CHARGES = {
    "оплата услуг маркета": "Удержание за услуги Маркета",
    "возврат компенсации за скидку": "Возврат компенсации за скидку",
    "возврат компенсации за оплату бонусами спасибо": "Возврат компенсации за оплату бонусами Спасибо",
    "возврат компенсации за оплату бонусами яндекс плюса": "Возврат компенсации за оплату бонусами Яндекс Плюса",
}
_NOTE = ("Возвраты платежей, сведения об удержаниях и восстановление товара сверяются отдельно. "
         "Эти формы не дают основания для расчёта исторической себестоимости возврата.")


def _empty(note):
    return {"note": note, "rows": []}


def _opaque_key(store, tx):
    token = json.dumps(["ym-return", store, tx], separators=(",", ":"))
    return sha256(token.encode("ascii")).hexdigest()


def build(books, store):
    """Project controlled transaction evidence, without deriving stock events from money."""
    payments, orders, items, repeated_items = {}, [], set(), set()
    try:
        for sheets in books.values():
            report = ym.parse_workbook(sheets)
            if not store or report.external_store_id != store:
                return _empty("Формы не совпадают с подтверждённым магазином.")
            if report.format == "ym_netting":
                if not report.scope or report.scope in payments or report.reported_total != report.total:
                    return _empty("Нужна одна полная сверенная форма «О платежах» на каждый месяц.")
                payments[report.scope] = (report, sheets)
            elif report.format == "ym_orders":
                positions = _order_items(sheets)
                repeated_items.update(items & positions)
                items.update(positions)
                orders.append(report)
    except ReportError:
        return _empty("Не удалось сверить структуру или контрольные суммы форм Маркета.")
    if not payments:
        return _empty("Нет сверенной формы «О платежах» за полный месяц.")

    order_refs = _buyer_refs(orders)
    credits, refunds = defaultdict(list), defaultdict(list)
    rows, seen = [], set()
    for month, (report, sheets) in sorted(payments.items()):
        payment_refs = _buyer_refs([report])
        for tx, valid_id, day, key, source, kind, amount, tab, line in _transactions(sheets):
            if tx in seen:
                return _empty("Одна транзакция заявлена в разных месяцах.")
            seen.add(tx)
            loc = f"«О платежах» {month}, лист {tab}, строка {line}"
            if source == _BUYER and kind == "начисление":
                if amount and valid_id and None not in key:
                    matched = (key[:2] not in repeated_items
                               and payment_refs.get(key) == order_refs.get(key) == [amount])
                    credits[key].append((day, amount, loc, matched))
                continue
            if source not in _CHARGES and source != _RETURN and kind != "возврат":
                continue
            row = {"key": _opaque_key(store, tx), "sku": key[1] or "SKU не подтверждён",
                   "period": month, "refs": [loc]}
            rows.append(row)
            if source == _RETURN:
                row["gap"] = _LINK_GAP
                if valid_id:
                    row.update(amount=_rub(-abs(amount)), amountLabel=_MOVEMENT_LABEL)
                    if amount and None not in key:
                        refunds[key].append((day, abs(amount), row))
            elif source in _CHARGES and kind in {"возврат", "удержание"} and valid_id and amount:
                # This statement entry is not allocated to a buyer refund, even if its key matches.
                row["charges"] = [{"label": _CHARGES[source], "amount": _rub(-abs(amount)), "refs": [loc]}]
                row["gap"] = "Связь удержания с возвратом товара не подтверждена."
            else:
                row["gap"] = "Нет подтверждённого основания отнести операцию к возврату платежа покупателя."

    for key, events in refunds.items():
        paid = credits.get(key, ())
        if len(paid) != 1 or not paid[0][3]:
            continue
        day, amount, loc, _ = paid[0]
        if any(refund_day < day for refund_day, _, _ in events):
            continue
        if sum(value for _, value, _ in events) > amount:
            for _, _, row in events:
                row["gap"] = _CAP_GAP
            continue
        for _, _, row in events:
            row["refs"].extend([loc, "«По заказам»: совпали реквизиты и сумма исходного платежа"])
            row["amountLabel"] = _LINKED_LABEL
            row["gap"] = _STOCK_GAP

    return {"note": _NOTE if rows else _NOTE + " В сверенных формах нет строк для показа.", "rows": rows}

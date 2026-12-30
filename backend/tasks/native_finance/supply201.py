"""Warehouse checks before purchasing. Financial activity is not a stock ledger."""

from . import yandex
from .model import norm
from itertools import chain


def _basis(preview):
    basis = preview.get("skuBasis") or {}
    period = basis.get("period")
    if not period:
        return
    for row in basis.get("rows", ()):
        sku = row.get("sku")
        refs = [r for r in row.get("refs", ()) if isinstance(r, str) and r.strip()]
        if not sku or not refs:
            continue
        qty = row.get("retainedUnits")
        if type(qty) is int and qty > 0:
            fact = f"Подтверждённое количество по реализации: {qty} ед. Это не остаток."
        else:
            fact = "Есть финансовые операции. Количество доступных единиц из сумм не определить."
        yield sku, f"SKU {sku} · {period}. {fact}", refs


def _ozon(preview):
    pair = (preview.get("comparison") or {}).get("reference388") or []
    if not pair:
        return
    current = max(pair, key=lambda doc: doc["month"])
    # One physical line is evidence of activity, not a balance or net demand.
    candidates = {}
    for _, kind, sku, qty, amount, line, *_ in current["result"]:
        if not sku:
            continue
        if kind in ("Размещение товаров на складе", "Размещение на складе", "Хранение") and amount < 0:
            rank = 0
            fact = f"Списание «{kind}». Сверьте платное хранение и свободный запас до пополнения."
        elif kind == "Сумма реализации" and qty > 0 and amount > 0:
            rank = 1
            fact = f"В строке реализации {qty} ед. Проверьте возвраты до заказа новой партии."
        elif kind == "Логистика" and amount < 0:
            rank = 2
            fact = "Есть списание за логистику. Сверьте склад отправления: доставка не доказывает выкуп."
        else:
            continue
        key = (rank, line)
        if sku not in candidates or key < candidates[sku][0]:
            candidates[sku] = key, fact
    for sku, ((_, line), fact) in sorted(candidates.items(), key=lambda entry: entry[1][0]):
        source = f"Начисления Ozon с {current['month']} · строка {line}"
        yield sku, f"SKU {sku} · {source}. {fact}", [source]


def _supplies(books, store):
    # Reuse the service parser, including its identification of unnamed tabs.
    for file_no, sheets in enumerate(books.values(), 1):
        for sheet_no, sheet in enumerate(sheets, 1):
            hit = yandex.single_header(sheet, (yandex._STORE, yandex._ACT))
            if not hit:
                continue
            start, cols = hit
            header = sheet.rows[start][1]
            supply = yandex._column(header, "Номер поставки на Маркете")
            if supply is None:
                continue
            signed = {}
            yandex._service_part(sheet, yandex._Coverage(), signed_lines=signed)
            sku_col = yandex._column(header, "Ваш SKU")
            records = dict(sheet.rows)
            for service in ("Приёмка поставки", "Приём излишков на складе"):
                for line, _ in signed.get(norm(service), ()):
                    row = records[line]
                    if yandex._store_id(row.get(cols[yandex._STORE])) != store:
                        continue
                    number = str(row.get(supply) or "").strip()
                    if not number:
                        continue
                    sku = str(row.get(sku_col) or "").strip()
                    prefix = f"SKU {sku} · " if sku else ""
                    ref = f"Файл {file_no}, лист {sheet_no}, строка {line}"
                    yield (number, sku, service), (
                        f"{prefix}Поставка № {number}: «{service}». Сверьте акт приёмки "
                        "с доступным остатком склада: услуга не подтверждает оприходование."
                    ), [ref]


def project(market, store, books, preview):
    """ok describes an evidence-backed check, never permission to ship."""
    hold = dict(status="hold", lines=[
        "Для сверки перед закупкой нужны строки реализации по SKU или акт приёмки с номером поставки."
    ], refs=[])
    if not books or not store or market not in ("ozon", "wildberries", "yandex"):
        return hold
    if (preview.get("intake") or {}).get("market", market) != market:
        return hold
    checks = _basis(preview)
    if market == "ozon":
        checks = chain(_ozon(preview), checks)
    elif market == "yandex":
        checks = chain(_supplies(books, store), checks)
    storage = {item["sku"] for item in (preview.get("itemAudit") or {}).get("items", ())
               if market == "wildberries" and item.get("fees", {}).get("Хранение", 0) > 0}
    seen, lines, refs = set(), [], []
    for key, fact, evidence in checks:
        if key in seen:
            continue
        seen.add(key)
        if key in storage:
            fact += " Есть расходы на хранение: проверьте свободный запас до повторной закупки."
        lines.append(fact)
        refs.extend(evidence[:2])
        if len(lines) == 8:
            break
    if not lines:
        return hold
    lines.insert(0, "До закупки сверьте по каждому складу доступный остаток и даты поступлений. "
                 "Не считайте принятую партию повторно как товар в пути. "
                 "Без этих данных и спроса по складам объём закупки и распределение не рассчитаны.")
    return dict(status="ok", lines=lines, refs=list(dict.fromkeys(refs)))

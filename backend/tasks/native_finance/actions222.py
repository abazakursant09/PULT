"""Prioritize amounts to investigate, not estimated savings."""


def _priority(row):
    if row["blocked"]:
        return (2, 0, False, False)
    total = row["total"]
    known = total is not None and total > 0
    return (0 if known else 1, -(row['net'] or 0) if known else 0, -total if known else 0,
            not row["turned"], not row["alert"])


def _action(row):
    if row["blocked"]:
        return "Сверьте противоречивые строки по артикулу до принятия решения."
    if 'units' in row and row['units'] is None:
        return "Сверьте количество по заказу и SKU в отчёте движения товара и акте приёмки."
    if row.get('turned') and 'размер' in (row.get('top') or '').lower():
        return "До следующей закупки сравните замеры партии с таблицей размеров в карточке."
    if row.get('turned'):
        return "До следующей закупки сверьте потери товара и стоимость доставки по каждой строке возврата."
    reason=(row.get('top') or '').lower()
    if 'размер' in reason:
        return "Сравните замеры возвращённого товара с таблицей размеров в карточке."
    if 'брак' in reason or 'дефект' in reason:
        return "Сверьте акты осмотра и партии возвращённых товаров до следующей отгрузки."
    if reason and row.get('count'):
        return "Проверьте указанные случаи по документам возврата. Причина из отчёта не доказывает дефект."
    if row["total"] is None:
        return "Сверьте суммы по всем статьям расходов: итог не подтверждён."
    top = (row["top"] or "").strip()
    if not top:
        return "Сопоставьте расходы по статьям и определите крупнейшую."
    if row["turned"]:
        return f"Сравните начисления по статье «{top}» до и после смены знака результата."
    if row["alert"]:
        return f"Сверьте тариф и объём начислений по статье «{top}» с отчётом."
    if row["net"] is None:
        return f"Сверьте выручку и расходы по артикулу, включая статью «{top}»."
    return f"Сравните расходы по статье «{top}» с предыдущим периодом."


def actions(rows: list) -> list:
    """Rank positive totals first; flags break ties, conflicts go last."""
    return [{**row, "action": _action(row)} for row in sorted(rows, key=_priority)]

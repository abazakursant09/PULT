"""Link one frozen plan to one normalized event, without combining quantities."""
from datetime import date


def _result(status, reason, ref=None):
    return dict(status=status, reason=reason, ref=ref)


def link(plan, rows) -> dict:
    kind = {"move": "transfer", "fast": "receipt"}.get(plan.get("decision"))
    if not kind or type(plan.get("qty")) is not int or plan["qty"] <= 0:
        return _result("conflict", "Неизвестное решение или неверное количество в плане.")

    candidate = None
    for row in rows:
        if row.get("kind") != kind or any(
            row.get(key) != plan[key] for key in ("market", "store", "sku", "batch")
        ):
            continue
        day = row.get("day")
        try:
            if date.fromisoformat(day).isoformat() != day:
                raise ValueError
        except (TypeError, ValueError):
            return _result("conflict", "Некорректная дата события.")
        if not plan["start"] <= day <= plan["end"]:
            continue
        if candidate is not None:
            return _result("conflict", "В периоде несколько событий, однозначной связи нет.")
        candidate = row

    if candidate is None:
        return _result("missing", "В периоде нет события нужного вида по этой партии.")
    if type(candidate.get("qty")) is not int or candidate["qty"] != plan["qty"]:
        return _result("conflict", "Количество не совпадает с планом.")
    ref = candidate.get("ref")
    if not isinstance(ref, str) or not ref or ref.strip() != ref:
        return _result("conflict", "Нет корректной ссылки на событие.")

    late = candidate["day"] > plan["deadline"]
    reason = "Событие после срока. " if late else "Событие в срок. "
    if kind == "receipt":
        reason += "Подтверждено только поступление, не его связь с решением."
    else:
        reason += "Перемещение совпадает с планом."
    return _result("late" if late else "matched", reason, ref)

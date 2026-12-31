from datetime import date


def _day(value):
    if not isinstance(value, str):
        raise ValueError
    day = date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError
    return day


def deadline(returned: str | None, due: str | None, asof: str | None) -> str:
    """Сравнить заданный срок с датой проверки, не выводя срок из даты возврата."""
    if due is None:
        return "Срок не указан. По дате возврата определить его нельзя."
    if asof is None:
        return "Не указана дата проверки срока."
    try:
        end, check = _day(due), _day(asof)
        start = _day(returned) if returned is not None else None
    except ValueError:
        return "Проверьте даты: нужен формат ГГГГ-ММ-ДД и существующая календарная дата."
    if start is not None and start > check:
        return "Дата возврата позже даты проверки. Проверьте даты."
    if start is not None and start > end:
        return "Срок указан раньше даты возврата. Проверьте даты."
    days = (end - check).days
    if days < 0:
        return f"Срок истёк {due}. Просрочка на {asof}: {-days} дн."
    if days == 0:
        return f"Срок истекает в день проверки ({due})."
    return f"До срока ({due}) на {asof} осталось {days} дн."

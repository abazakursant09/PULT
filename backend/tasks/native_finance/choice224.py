"""Compare expected savings and implementation costs in integer kopecks."""


def _skip(note):
    return dict(name=None, net=None, note=note)


def choice(options: list) -> dict:
    if not isinstance(options, list) or not options:
        return _skip("Нет вариантов для сравнения.")

    savings = {}
    for option in options:
        if not isinstance(option, dict):
            return _skip("Недостаточно данных для сравнения всех вариантов.")
        name = option.get("name")
        if not isinstance(name, str) or not name.strip() or name.strip() in savings:
            return _skip("Укажите разные непустые названия вариантов.")
        saved, cost = option.get("saved"), option.get("cost")
        if any(type(value) is not int or value < 0 for value in (saved, cost)):
            return _skip("Уточните ожидаемую экономию и затраты по каждому варианту.")
        savings[name.strip()] = saved - cost

    best = max(savings.values())
    if best <= 0:
        return _skip("Ни один вариант не даёт положительной чистой экономии.")
    leaders = [name for name, net in savings.items() if net == best]
    if len(leaders) != 1:
        return _skip("У нескольких вариантов одинаковая максимальная чистая экономия.")
    return dict(name=leaders[0], net=best,
                note="Наибольшая ожидаемая экономия после вычета затрат.")

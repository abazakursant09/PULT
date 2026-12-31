"""Compare complete scenarios for the same SKU volume and period, in kopecks."""

_NAMES = {
    "скидка": ("discount",),
    "хранение": ("storage", "hold"),
    "перемещение": ("transfer", "move", "relocation"),
    "вывоз": ("removal", "withdrawal", "pickup", "remove"),
}


def _rub(n):
    whole, fraction = divmod(abs(n), 100)
    digits = f"{whole:,}".replace(",", " ")
    return f"{'-' if n < 0 else ''}{digits},{fraction:02d} ₽"


def _line(item):
    prefix = f"SKU {item['sku']}: "
    raw = item.get("scenarios")
    if not isinstance(raw, dict) or not raw:
        return prefix + "Для выбора укажите поступления и все расходы за один период на одинаковый объём: " + ", ".join(_NAMES) + "."
    results = {}
    missing = []
    for name, aliases in _NAMES.items():
        matches = [v for k, v in raw.items()
                   if isinstance(k, str) and k.strip().casefold() in (name, *aliases)]
        if len(matches) > 1:
            missing.append(name + " — оставьте один расчёт")
            continue
        data = matches[0] if matches and isinstance(matches[0], dict) else {}
        fields = [label for key, label in (("proceeds", "поступления"), ("expenses", "все расходы"))
                  if type(data.get(key)) is not int or data[key] < 0]
        if fields:
            missing.append(name + " — " + " и ".join(fields))
            continue
        results[name] = data["proceeds"] - data["expenses"]
    if missing:
        return prefix + "Для выбора проверьте суммы в копейках: " + "; ".join(missing) + "."

    best = max(results.values())
    winners = [name for name, amount in results.items() if amount == best]
    label = "Наименьший убыток" if best < 0 else "Лучший результат"
    decision = label + " — " + ", ".join(winners)
    if len(winners) > 1:
        decision += " (равноценны)"
    else:
        runner_up = max(value for value in results.values() if value < best)
        decision += ", преимущество перед вторым вариантом " + _rub(best - runner_up)
    details = "; ".join(f"{name}: {_rub(amount)}" for name, amount in results.items())
    return prefix + decision + ". После расходов: " + details + "."


def assess(items: list[dict]) -> list[str]:
    return [_line(item) for item in items]

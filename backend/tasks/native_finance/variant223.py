"""Сравнение вариантов одного SKU в одном магазине."""
from fractions import Fraction


def variant(rows: list) -> str:
    """Сигнал для проверки, не статистический вывод: от 30 продаж на вариант,
    от 3 возвратов у лидера, отрыв минимум вдвое и на 5 процентных пунктов.
    """
    if not isinstance(rows, list):
        return ""
    seen = {}
    candidates = []
    for row in rows:
        if row is None:
            continue
        if not isinstance(row, dict):
            return ""
        name = row.get("variant")
        if not isinstance(name, str) or not name.strip():
            return ""
        name = " ".join(name.split())
        sold, returned = row.get("sold"), row.get("returned")
        if type(sold) is not int or type(returned) is not int or not 0 <= returned <= sold:
            return ""
        key = name.casefold()
        if key in seen:
            if seen[key] != (sold, returned):
                return ""
            continue
        seen[key] = sold, returned
        if sold >= 30:
            candidates.append((Fraction(returned, sold), name, returned, sold))

    if len(candidates) < 2:
        return ""
    candidates.sort(reverse=True)
    rate, name, returned, sold = candidates[0]
    other, peer, _, _ = candidates[1]
    if returned < 3 or rate < 2 * other or rate - other < Fraction(5, 100):
        return ""
    high = f"{float(rate):.1%}".replace(".", ",")
    next_rate = f"{float(other):.1%}".replace(".", ",")
    return (f"Проверьте вариант «{name}»: доля возвратов {high} ({returned} из {sold} продаж). "
            f"У следующего по доле варианта «{peer}» — {next_rate}.")

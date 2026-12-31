from decimal import Decimal


_TYPES = {
    "Размещение на складе": "Склад",
    "Подписка Premium": "Подписка",
    "Аналитика Premium": "Аналитика",
    "Обработка брака": "Обработка",
    "Доставка грузоместа до точки приёмки": "Доставка",
    "Кросс-докинг": "Склад",
    "Обработка товара в составе грузоместа: Сортировка по составу": "Обработка",
    "Бронирование места и персонала для поставки с неполным составом в составе грузоместа": "Бронирование",
    "Дополнительная упаковка товара на складе": "Упаковка",
    "Взаимозачет требований между Договорами": "Взаимозачёт",
    "Обработка опознанных излишков в составе грузоместа": "Обработка",
    "Реклама": "Реклама",
    "Трафареты": "Реклама",
    "Вывод в топ": "Реклама",
    "Оплата за клик": "Реклама",
    "Оплата за заказ": "Реклама",
    "Продвижение с оплатой за клик": "Реклама",
    "Продвижение с оплатой за заказ": "Реклама",
    "Продвижение товаров": "Реклама",
    "Медийная реклама": "Реклама",
    "Баннеры": "Реклама",
    "Логистика": "Доставка",
    "Обратная логистика": "Возвраты",
    "Обработка возвратов, отмен и невыкупов партнёрами": "Обработка",
    "Доставка до места выдачи": "Доставка",
    "Последняя миля": "Доставка",
    "Хранение": "Склад",
    "Размещение товаров на складе": "Склад",
    "Эквайринг": "Платежи",
    "Вознаграждение за продажу": "Комиссия",
    "Сумма реализации": "Продажи",
    "Возврат суммы реализации": "Возвраты",
}


def general(a, b):
    """Reconcile signed postings without SKU; classify by exact label only."""
    zero = Decimal(0)

    def collect(records):
        amounts, lines = {}, {}
        total = ads = zero
        for label, sku, amount, line, _ in records:
            if sku:
                continue
            debit, credit = amounts.get(label, (zero, zero))
            amounts[label] = (debit + max(-amount, zero), credit + max(amount, zero))
            lines.setdefault((label, amount > 0), line)
            total += amount
            if _TYPES.get(label) == "Реклама":
                ads += amount
        return amounts, lines, total, ads

    def money(value):
        return format(value or zero, ",.2f").replace(",", " ").replace(".", ",").removesuffix(",00")

    def pair(x, y):
        return f"{money(x)} → {money(y)}"

    old, refs_a, total_a, ads_a = collect(a)
    new, refs_b, total_b, ads_b = collect(b)
    other_a, other_b = total_a - ads_a, total_b - ads_b
    empty = (zero, zero)
    labels = sorted(old.keys() | new.keys(),
                    key=lambda k: (-new.get(k, empty)[0], k))
    rows = []
    for label in labels:
        d0, c0 = old.get(label, empty)
        d1, c1 = new.get(label, empty)
        rows.append([label or "Без названия", _TYPES.get(label, "Прочее"),
                     money(c0-d0) if label in old else "—",money(c1-d1) if label in new else "—",
                     money((c1-d1)-(c0-d0)) if label in old and label in new else "—"])
        if (d0 and c0) or (d1 and c1):
            for name,x,y in [('списано',-d0,-d1),('зачислено',c0,c1)]:
                rows.append(['↳ '+label,name,money(x) if label in old else "—",
                             money(y) if label in new else "—","—"])

    def sample(lines):
        return [lines[label, positive] for label in labels for positive in (False, True)
                if (label, positive) in lines][:6]

    return {
        "title": "Начисления без SKU",
        "lead": (f"Сальдо без SKU: {pair(total_a, total_b)} ₽. "
                 f"Из них реклама: {pair(ads_a, ads_b)} ₽; "
                 f"остальные статьи: {pair(other_a, other_b)} ₽."),
        "heads": ["Статья", "Тип", "Было, ₽", "Стало, ₽", "Разница, ₽"],
        "rows": rows,
        "check": ("Было → стало. Сальдо — зачисления минус списания. "
                  "Сверьте крупнейшие списания с детализацией услуг. "
                  "Прочерк — нет строк или сравнения. "
                  "Распределяйте суммы по товарам только при наличии связи с SKU."),
        "refs": [sample(refs_a), sample(refs_b)],
        "gap": money(other_b) + " ₽",
    }

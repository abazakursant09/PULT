"""Синтетические XLSX для проверки загрузки без дополнительных таблиц."""


def books65(m):
    if m != "ozon":
        from test_owner_pulse import reports
        return reports(m)

    from test_native_finance_sku_charges import book

    files = []
    for month, sales42, shipping42, ads42, sales43 in (
        ("07", 500, 60, 15, 300),
        ("08", 450, 105, 19, 340),
    ):
        rows = [
            [f"Период: с 01.{month}.2026 по 31.{month}.2026"],
            ["ID магазина", "7100"],
            ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления",
             "Сумма итого, руб.", "SKU", "Группа товаров", "Количество"],
        ]
        for sku, group, qty, sales, shipping, ads in (
            (42, "Книги", 2, sales42, shipping42, ads42),
            (43, "Игры", 1, sales43, 20, 10),
        ):
            for service, kind, amount, units in (
                ("Услуги доставки", "Логистика", -shipping, None),
                ("Продвижение и реклама", "Оплата за клик", -ads, None),
                ("Продажи", "Сумма реализации", sales, qty),
            ):
                rows.append([f"{month}{len(rows)}", f"2026-{month}-25", service,
                             kind, amount, sku, group, units])
        files.append(book(rows))
    return files, "2026-07-01/2026-07-31,2026-08-01/2026-08-31"

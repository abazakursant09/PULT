"""Synthetic original-format XLSX, exercised without routes, network or database."""

from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

import pytest

from tasks.native_finance.native_intake import (
    IntakeReviewError, ReviewedRegistryUnavailable, build_configured_intake_preview,
)
from test_native_finance_sku_charges import ozon_accruals, ozon_pair, ym_services
from test_native_finance_sku_fixtures import book


def _wb():
    out = []
    for doc, start, end, delivery, ads in (
        ("501", "2024-02-05", "2024-02-11", 40, "1000.20"),
        ("502", "2024-02-12", "2024-02-18", 75, "1500.25"),
    ):
        out.append(book([
            ["Номер отчёта", "Тип отчёта", "Дата начала", "Дата конца", "Валюта", "ID магазина",
             "Продажа", "К перечислению за товар", "Стоимость доставки", "Стоимость хранения",
             "Стоимость обработки товара", "Общая сумма штрафов", "Итого к оплате", "Прочие удержания/выплаты"],
            [doc, "Основной", start, end, "RUB", "7100", 1200, 1000, delivery, 10, 3, 2, 900, 98],
        ]))
        p = [doc, start, end, "Основной", "7100", "RUB"]
        out.append(book([
            ["Номер отчёта", "Дата начала отчетного периода", "Дата окончания отчетного периода",
             "Тип отчёта", "ID магазина", "Валюта", "Тип документа", "Обоснование для оплаты", "Код номенклатуры",
             "К перечислению Продавцу за реализованный товар", "Удержания", "Виды логистики, штрафов и корректировок",
             "Номер операции", "Srid", "Услуги по доставке товара покупателю",
             "Сумма, удержанная за начисленные баллы программы лояльности",
             "Стоимость участия в программе лояльности", "Компенсация скидки по программе лояльности"],
            [*p, "Продажа", "Продажа", 321, 1000, None, None, None, "synthetic-sale-id", None, "8.23", "1.01", "3.24"],
            [*p, None, "Логистика", None, None, None, None, None, "synthetic-delivery-id", delivery],
            [*p, None, "Удержание", None, None, ads, "ВБ.Продвижение", "synthetic-ad-id"],
        ]))
    return out


def _ozon():
    forms = ozon_pair()
    forms[0] = book([
        ["Отчёт о реализации № 55190 от 30.09.2026"],
        ["Реализация товаров за период с 01.09.2026 по 30.09.2026"], ["ID магазина", "7100"],
        ["№ п/п", "Название товара", "Артикул", "SKU", "Штрих-код товара",
         "Реализовано", None, "Возвращено клиентом", None],
        [None]*5 + ["Реализовано на сумму, руб.", "Баллы за скидки", "Возвращено на сумму, руб.", "Баллы за скидки"],
        [1, "Тестовый товар", "test-other", 86205, None, 1300, "12.03", 300, "2.02"],
        [None]*5 + [1300, "12.03", 300, "2.02"],
        [None, "Итого реализовано (за вычетом возвратов) (руб.):", 1000],
    ])
    return [*forms,
            ozon_accruals("09", "30", [("1", "Услуги доставки", "Доставка", -83, 86205, "SYNTH-9061", None),
                                        ("2", "Продвижение и реклама", "Оплата за клик", -31, 86205, None, "3182")]),
            ozon_accruals("10", "31", [("3", "Услуги доставки", "Доставка", -93, 86205, "SYNTH-9061", None),
                                        ("4", "Продвижение и реклама", "Оплата за клик", -52, 86205, None, "3182")])]


def _ym():
    return [ym_services("2026-04", "2026-04-30", [("Доставка", 50, "701", "test-sku"),
                                                ("Буст продаж", 21, "702", "test-sku")]),
            ym_services("2026-05", "2026-05-03", [("Доставка", 80, "703", "test-sku"),
                                                ("Буст продаж", 22, "703", "test-sku")]),
            book([
                ["Отчётный период по дате транзакции: 2026-05-01 — 2026-05-31"], ["Без фильтров"],
                ["ID транзакции", "ID магазинов", "Сумма транзакции", "Тип транзакции",
                 "Дата транзакции", "Источник транзакции", "Номер заказа или отгрузки", "Ваш SKU",
                 "Сумма платежного поручения или удерживаемая за услуги сумма"],
                ["synthetic-pay-a", "910703", "120.43", "Начисление", "2026-05-02", "Компенсация за скидку", 983456701, "test-sku", 777],
                ["synthetic-pay-b", "910703", "20.05", "Возврат", "2026-05-02", "Возврат компенсации за скидку", 983456701, "test-sku", 777],
                ["Итого", None, "100.38"],
            ])]


CASES = {
    "wb": ("wildberries", "7100", "2024-02-05/2024-02-11,2024-02-12/2024-02-18", _wb, [0, 0, 1, 1]),
    "ozon": ("ozon", "7100", "2026-09-01/2026-09-30,2026-10-01/2026-10-31", _ozon, [0, 0, 1, 1, 0, 1]),
    "ym": ("yandex", "910703", "2026-04-01/2026-04-30,2026-05-01/2026-05-31", _ym, [0, 1, 1]),
}


def _replace(raw, *edits):
    data = BytesIO()
    with ZipFile(BytesIO(raw)) as src, ZipFile(data, "w", ZIP_DEFLATED) as dst:
        for item in src.infolist():
            contents = src.read(item)
            if item.filename.startswith("xl/worksheets/"):
                for old, new in edits:
                    contents = contents.replace(old.encode(), new.encode())
            dst.writestr(item.filename, contents)
    return data.getvalue()


def _fixture(name):
    market, store, periods, make, spans = CASES[name]
    base = make()
    files = [_replace(raw, ("ID магазинов", "ID кабинетов"),
                      ("ID магазина", "Client ID" if name == "ozon" else "ID кабинета")) for raw in base]
    rows = [dict(sha256=sha256(raw).hexdigest(), market=market, shop=store,
                 periods=[periods.split(",")[span]], export_ref=f"synthetic-export-{i}",
                 review_ref=f"synthetic-review-{i}", source="reviewed_cabinet_download")
            for i, (raw, span) in enumerate(zip(files, spans, strict=True))]
    return market, store, periods, base, files, rows


def _snapshot(path, rows):
    path.write_text(json.dumps({"version": 1, "exports": rows}), encoding="utf-8")
    return str(path)


@pytest.mark.parametrize("name", CASES)
def test_registry_scope_and_repeat(name, tmp_path):
    market, store, periods, base, files, rows = _fixture(name)
    path = tmp_path / "synthetic-registry.json"
    reviewed = _snapshot(path, rows)

    def run(books=files, shop=store, authority=reviewed):
        return build_configured_intake_preview(market, shop, books, periods, reviewed_path=authority)

    result = run()
    assert result["intake"]["reviewedFiles"] == len(files)
    assert all(r["status"] == "accepted" for r in result["documentReview"]["documents"])
    embedded = run(base, authority=None)
    assert embedded["intake"]["files"] == len(files)
    repeat = run([*reversed(files), files[0]])
    for key in ("logisticsGrowth", "adReview", "promoFunding"):
        assert repeat[key] == result[key]
        assert result[key] == embedded[key], f"{name}: {key} discarded reviewed provenance"

    for books, shop, authority in ((files, store, None), (files, "9999", reviewed),
                                   ([files[0] + b"changed", *files[1:]], store, reviewed)):
        with pytest.raises(IntakeReviewError):
            run(books, shop, authority)
    _snapshot(path, [{**rows[0], "periods": ["2025-01-01/2025-01-31"]}, *rows[1:]])
    with pytest.raises(IntakeReviewError):
        run()
    _snapshot(path, rows[1:])
    with pytest.raises(IntakeReviewError):
        run()


def test_broken_authority_never_falls_back_to_embedded_id(tmp_path):
    market, store, periods, base, _, _ = _fixture("ozon")
    invalid = tmp_path / "invalid.json"
    invalid.write_text('{"version":1,"version":1,"exports":[]}', encoding="utf-8")
    for path in (str(tmp_path / "absent.json"), str(invalid), "relative-registry.json"):
        with pytest.raises(ReviewedRegistryUnavailable) as error:
            build_configured_intake_preview(market, store, base, periods, reviewed_path=path)
        assert path not in str(error.value)


def test_ym_replacement_requires_exact_kopecks_even_with_verified_origin(tmp_path):
    market, store, periods, _, books, claims = _fixture("ym")
    path = tmp_path / "synthetic-registry.json"

    def run(files, rows):
        return build_configured_intake_preview(market, store, files, periods, reviewed_path=_snapshot(path, rows))

    first = run(books, claims)["promoFunding"]
    subtotal, = first["compensationSubtotals"]
    assert subtotal["amount"] == "100,38 ₽" and len(subtotal["refs"]) == 2
    changed = _replace(books[-1], ("100.38", "100.39"))
    assert changed != books[-1]
    with pytest.raises(IntakeReviewError):
        run([*books[:-1], changed], [*claims[:-1], {**claims[-1], "sha256": sha256(changed).hexdigest()}])
    assert run(books, claims)["promoFunding"] == first


if __name__ == "__main__":
    results = {}
    with TemporaryDirectory() as out:
        for name in CASES:
            market, store, periods, _, files, rows = _fixture(name)
            path = _snapshot(Path(out) / f"{name}.json", rows)
            results[name] = build_configured_intake_preview(market, store, files, periods, reviewed_path=path)
    print(json.dumps(results, default=str, ensure_ascii=True))

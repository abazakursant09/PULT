"""Synthetic WB report identity and replacement checks; no original inputs."""
import pytest

from tasks.native_finance.report_preview import build_report_preview
from tasks.native_finance.wb_evidence import delivery_controls
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book


BEFORE = ("2024-02-05", "2024-02-11")
AFTER = ("2024-02-12", "2024-02-18")
MAIN, BUYOUT = "Основной", "По выкупам"
DOCS = (("501", MAIN, BEFORE, 40), ("502", BUYOUT, BEFORE, 4),
        ("503", MAIN, AFTER, 75), ("504", BUYOUT, AFTER, 6))


def summary(docs=DOCS):
    return book([
        ["Номер отчёта", "Тип отчёта", "Дата начала", "Дата конца", "Валюта", "ID магазина",
         "Продажа", "К перечислению за товар", "Стоимость доставки", "Итого к оплате",
         "Прочие удержания/выплаты"],
        *[[doc, kind, *span, "RUB", "7100", 1200, 1000, delivery, 900, 98]
          for doc, kind, span, delivery in docs],
    ])


def detail(doc, kind, span, delivery, *, shop="7100", ad="18.25", loyalty=None,
           blank_delivery_kind=False):
    prefix = [doc, *span, kind, shop, "RUB"]
    shipping = [doc, *span, None, shop, "RUB"] if blank_delivery_kind else prefix
    return book([
        ["Номер отчёта", "Дата начала отчетного периода", "Дата окончания отчетного периода",
         "Тип отчёта", "ID магазина", "Валюта", "Тип документа", "Обоснование для оплаты",
         "Код номенклатуры", "К перечислению Продавцу за реализованный товар",
         "Удержания", "Виды логистики, штрафов и корректировок", "Номер операции", "Srid",
         "Услуги по доставке товара покупателю", "Стоимость участия в программе лояльности"],
        [*prefix, "Продажа", "Продажа", 321, 1000, None, None, None, "synthetic-sale", None, loyalty],
        [*shipping, None, "Логистика", None, None, None, None, None, "synthetic-delivery", delivery],
        [*prefix, None, "Удержание", None, None, ad, "ВБ.Продвижение", "synthetic-ad"],
    ])


def controls(*books):
    from tasks.native_finance.wb_evidence import summary_control
    from tasks.native_finance import wb, wb_weekly

    weekly = summary()
    sheet, = read_xlsx(weekly)
    head, _ = wb._header(sheet, wb_weekly._BASE)
    weeks = {}
    for (n, row), line in zip(sheet.rows[head+1:], wb_weekly.statement_lines(sheet), strict=True):
        weeks.setdefault(line["start"], {})[line["statement"]] = summary_control(
            n, row, line, sheet.rows[head][1],
        )
    return {row["document"]: row for row in delivery_controls(books, [weekly], weeks, locations=True)}


@pytest.mark.parametrize(("attachment", "status"), [
    (lambda: detail(*DOCS[2]), "balanced"),
    (lambda: detail("999", MAIN, AFTER, 75), "missing"),
    (lambda: detail("503", BUYOUT, AFTER, 75), "conflict"),
    (lambda: detail("503", MAIN, AFTER, 75, shop="7200"), "store_unverified"),
    (lambda: detail("503", MAIN, (AFTER[0], "2024-02-17"), 75), "conflict"),
    (lambda: detail("503", None, AFTER, 75), "conflict"),
    (lambda: detail(*DOCS[2], blank_delivery_kind=True), "conflict"),
], ids=["exact", "wrong-report-link", "wrong-type", "wrong-shop", "partial-period",
        "absent-type", "partial-type"])
def test_delivery_requires_exact_document_evidence(attachment, status):
    check = controls(attachment())["503"]
    assert check["status"] == status
    if status == "balanced":
        assert check["period"] == "2024-02-12/2024-02-18"
        assert check["kind"] == MAIN
        assert check["expected"] == check["actual"] == "75.00"
        assert check["residual"] == "0.00"
        assert check["locations"] == (1, [3], 1)
    else:
        assert check["actual"] is None
        assert "locations" not in check


def test_buyout_does_not_close_main_and_conflicting_copies_do_not_close_either():
    buyout = detail(*DOCS[3])
    assert controls(buyout)["504"]["actual"] == "6.00"
    assert controls(buyout)["503"]["status"] == "missing"
    assert controls(detail(*DOCS[2]), detail(*DOCS[2], ad="29.00"))["503"]["status"] == "conflict"


def test_duplicate_replay_and_replacement_use_only_current_upload():
    prior = [summary(), *(detail(*doc, loyalty="1.01") for doc in DOCS)]
    previous = build_report_preview("wildberries", "7100", prior)
    assert build_report_preview("wildberries", "7100", [*prior, prior[-1]]) == previous
    logistics = previous["logisticsGrowth"]["rows"][0]
    assert (logistics["before"], logistics["after"]) == ("44,00 ₽", "81,00 ₽")
    assert {row["spent"] for row in previous["adReview"]["rows"]} == {"18,25 ₽"}
    assert len(previous["adReview"]["rows"]) == 2
    assert any("seller" in row for row in previous["promoFunding"]["rows"])

    docs = (*DOCS[:2], ("503", MAIN, AFTER, 60), DOCS[3])
    replacement = [summary(docs), detail(*docs[0]), detail(*docs[1]),
                   detail(*docs[2], ad="29.00"), detail(*docs[3])]
    result = build_report_preview("wildberries", "7100", replacement)
    assert result["logisticsGrowth"]["rows"][0]["after"] == "66,00 ₽"
    assert {row["spent"] for row in result["adReview"]["rows"]} == {"29,00 ₽", "18,25 ₽"}
    assert next(row for row in result["adReview"]["rows"] if MAIN in row["label"])["previous"] == "18,25 ₽"

    summary_only = build_report_preview("wildberries", "7100", [replacement[0]])
    assert summary_only["logisticsGrowth"]["rows"][0]["after"] == "66,00 ₽"
    assert "countAfter" not in summary_only["logisticsGrowth"]["rows"][0]
    assert not summary_only["adReview"]["rows"]
    assert all(row["payer"] == "unknown" for row in summary_only["promoFunding"]["rows"])

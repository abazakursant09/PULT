from tasks.native_finance.ozon219 import extract
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_basis_ozon import form
from test_selfservice import read


def sample219():
    """Matched synthetic September 2026 realization forms for shop 7100."""
    return [
        form(True, [(86205, 1200, 0, 3, 0), (86205, 0, 400.25, 0, 1)]),
        form(False, [(86205, 1200, 400.25, 3, 1)]),
    ]


def test_admission_and_physical_return():
    files = sample219()
    preview = read("ozon", files, shop="7100")
    assert preview["intake"]["periods"] == ["2026-09-01/2026-09-30"]
    books = {raw: read_xlsx(raw) for raw in files}
    assert extract(books, preview, "7100") == [dict(
        ref="Файл 1, лист 1, строка 7", sku="86205", order="SYNTH-9061",
        id=None, qty=1, amount=40025, forward=None, reverse=None,
        label="Возврат по позаказному отчёту о реализации Ozon",
    )]
    assert extract(books, preview, "7101") == []
    assert extract(books, {"intake": {"market": "yandex"}}, "7100") == []


def test_same_posting_does_not_merge_rows_or_invent_missing_values():
    items = [(86205, 0, 20, 0, None), (86205, 0, 0, 0, 2)]
    files = [form(False, items), form(True, items)]
    books = {raw: read_xlsx(raw) for raw in files}
    first, second = extract(books, {}, "7100")
    assert first["ref"] == "Файл 2, лист 1, строка 6"
    assert second["ref"] == "Файл 2, лист 1, строка 7"
    assert (first["amount"], first["qty"]) == (2000, None)
    assert (second["amount"], second["qty"]) == (None, 2)
    assert first["order"] == second["order"] == "SYNTH-9061"
    assert first["id"] is second["id"] is None


def test_no_events_from_monthly_totals_or_sales():
    monthly = sample219()[1]
    sales = form(True, [(86205, 1200, 0, 3, 0)])
    assert extract({raw: read_xlsx(raw) for raw in (monthly, sales)}, {}, "7100") == []

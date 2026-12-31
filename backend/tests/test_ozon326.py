from tasks.native_finance.ozon326 import extract
from test_native_finance_sku_fixtures import book
from test_selfservice import read
from test_signals201 import month


def bulk_case(n=150):
    """Two synthetic Ozon accrual workbooks, shop 7100, SKU 100001..100000+n."""
    files = []
    for m, extra, expense in (("07", 0, -100), ("08", 50, -120)):
        rows = [
            [f"Период: с 01.{m}.2026 по 31.{m}.2026"], ["ID магазина", "7100"],
            ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления",
             "Сумма итого, руб.", "SKU", "Группа товаров", "Количество"],
        ]
        for i in range(1, n + 1):
            sku = 100000 + i
            day = f"2026-{m}-{1 + (i - 1) % 31:02}"
            rows.append([f"{m}{i:06}1", day, "Продажи", "Сумма реализации",
                         1000 + i + extra, sku, "Книги", 1])
            rows.append([f"{m}{i:06}2", day, "Услуги доставки", "Логистика",
                         expense, sku, "Книги", 1])
        files.append(book(rows))
    return files, "2026-07-01/2026-07-31,2026-08-01/2026-08-31"


def test_bulk_tail_through_admitted_xlsx():
    files, p = bulk_case()
    view = read("ozon", files, p, shop="7100")
    assert view["intake"]["periods"] == p.split(",")
    booked = view["comparison"]["bookedSku"]
    assert len(booked) == 150 and booked[-1]["sku"] == "100150"
    assert [r["sales"] for r in booked[-1]["pair"]] == [115000, 120000]
    assert [r["delivery"] for r in booked[-1]["pair"]] == [10000, 12000]
    cards = extract(view)
    assert len(cards) == 601
    assert {r["sku"] for r in cards if r["sku"]} == {str(100000 + i) for i in range(1, 151)}
    assert [r["amount"] for r in cards if r["sku"] == "100150"] == [120000, 12000, 108000, 3000]


def test_conflicts_isolate_only_affected_sku():
    files, p = bulk_case(3)
    view = read("ozon", files, p, shop="7100")
    form = dict(sku="100001", realization="1051,00 ₽", refs=["строка 4"], retainedUnits=1)
    view["skuBasis"] = dict(period="2026-08", rows=[form])
    assert len(extract(view)) == 13
    for forms in ([form, form], [dict(form, realization="1051,01 ₽")], [dict(form, retainedUnits=2)]):
        view["skuBasis"]["rows"] = forms
        cards = extract(view)
        assert [r["status"] for r in cards if r["sku"] == "100001"] == ["hold"]
        assert sum(r["sku"] == "100003" for r in cards) == 4
    view["skuBasis"]["rows"] = []
    lines = view["comparison"]["reference388"][1]["result"]
    lines.append(lines[-1].copy())
    cards = extract(view)
    assert [r["status"] for r in cards if r["sku"] == "100003"] == ["hold"]
    assert sum(r["sku"] == "100001" for r in cards) == 4


def test_admitted_accrual_pair_by_sku():
    first = month("09", "30", -18)
    second = month("10", "31", -22)
    view = read("ozon", [second, first, second], shop="7100")
    cards = extract(view)
    assert cards == extract(read("ozon", [first, second], shop="7100"))
    assert {r["sku"] for r in cards} == {"42", "43", ""}
    for row in cards:
        assert set(row) == {"sku", "title", "detail", "action", "amount", "status"}
        assert all(isinstance(row[k], str) and row[k].strip() for k in ("title", "detail", "action"))
        assert row["status"] in ("fact", "check", "hold")
        assert row["amount"] is None or type(row["amount"]) is int
    by_title = {r["title"]: r["amount"] for r in cards if r["sku"] == "42"}
    assert by_title == {
        "Реализация по начислениям Ozon": 22000,
        "Прямые расходы Ozon": 4400,
        "Результат до себестоимости": 17600,
        "Изменение результата по начислениям": -800,
    }
    assert any(r["sku"] == "43" and r["amount"] == 19600 for r in cards)
    assert cards[-1]["status"] == "hold" and cards[-1]["amount"] is None


def test_realization_and_partial_direct_rows_do_not_make_profit():
    basis = dict(period="2026-08", rows=[dict(sku="007", realization="89,07 ₽", refs=["строка 8"])])
    lines = [
        [1, "Сумма реализации", "007", 1, 12000, 4, "", ""],
        [2, "Логистика", "007", 0, -210, 5, "", ""],
        [3, "Оплата за клик", "", 0, -300, 6, "", ""],
        [4, "Прочее", "007", 0, -500, 7, "", ""],
    ]
    pair = [dict(month="2026-07-01", result=[]), dict(month="2026-08-01", result=lines)]
    view = dict(intake=dict(market="ozon"), skuBasis=basis,
                comparison=dict(reference388=pair, skuIssues=["нет SKU"]))
    cards = extract(view)
    assert [r["amount"] for r in cards] == [8907, -210, None]
    assert "строка 5" in cards[1]["detail"]
    assert extract(dict(view, intake=dict(market="yandex"))) == []
    assert extract({}) == []


def test_all_expenses_once_and_ambiguous_data_withheld():
    a = dict(sales=10000, qty=1, fee=300, delivery=500, ads=100)
    b = dict(a, ads=101)
    item = dict(sku="A", direct=True, pair=[a, b])

    def run(items):
        return extract(dict(intake=dict(market="ozon"), comparison=dict(bookedSku=items)))

    assert [r["amount"] for r in run([item])] == [10000, 901, 9099, -1, None]
    for items in ([item, item], [dict(item, direct=False)], [dict(item, pair=[a, dict(b, fee=None)])]):
        assert all(r["amount"] is None for r in run(items))
    assert len(run([dict(item, sku=str(i)) for i in range(40)])) == 161

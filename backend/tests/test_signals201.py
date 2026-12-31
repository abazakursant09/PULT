from test_selfservice import read
from test_native_finance_sku_fixtures import book
from tasks.native_finance.summary_history import history
from tasks.native_finance.owner_pulse import overview


def month(m, end, fee):
    rows = [[f"Период: с 01.{m}.2026 по {end}.{m}.2026"], ["ID магазина", "7100"],
            ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления",
             "Сумма итого, руб.", "SKU", "Группа товаров", "Количество"]]
    for i in range(4):
        for j, (group, kind, value) in enumerate([
            ("Продажи", "Сумма реализации", 100+i*10), ("Услуги доставки", "Логистика", fee)
        ]):
            rows.append([m+str(i*2+j+1), f"2026-{m}-{3+i*7:02}", group, kind, value,
                         42+i%2, ["Книги", "Игры"][i%2], 1])
    return book(rows)


def test_native_replacement_and_owner_scope(tmp_path):
    path = str(tmp_path / "synthetic.sqlite")
    store = ("owner", "demo", "ozon", "7100")
    shops = [("demo", "Demo", "ozon", "7100")]
    first = month("09", "30", -18)
    previous = None
    for fee in (-22, -30):
        second = month("10", "31", fee)
        files = [first, second]
        result = read("ozon", files)
        signals = result["signals"]
        assert set(signals) == {"native", "demand", "shortage", "supply", "batches", "agenda", "portfolio"}
        for key in ("native", "agenda"):
            assert signals[key]["status"] == "ok", signals[key]
            assert signals[key]["refs"]
        assert signals["native"]["lines"] != previous
        previous = signals["native"]["lines"]
        assert ("+16,00" if fee == -22 else "+48,00") in " ".join(previous)
        assert read("ozon", [first, first, second])["signals"] == signals
        assert read("ozon", files+[second])["signals"] == signals
        history(path, store, result, files)
        row, = overview(path, shops, "owner")
        assert row["signals"] == signals
        assert overview(path, shops, "other") == []


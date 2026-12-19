import unittest
from decimal import Decimal as D

from tasks.native_finance.financial_rules import money
from tasks.native_finance.ozon_sku_charges import _read as read_charges
from tasks.native_finance.ozon_sku_report import _shop_id
from tasks.native_finance.sku_basis_ozon import build
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_charges import ozon_accruals
from test_native_finance_sku_fixtures import book, ozon_form


def form(order, items, *, doc=55190, quantity=True, control_delta=0):
    top = ["№ п/п", "Название товара", "Артикул", "SKU", "Штрих-код товара",
           "Реализовано", None, None, None, "Возвращено клиентом", None, None, None]
    bottom = [None] * 5 + ["Реализовано на сумму, руб.", None, "Кол-во" if quantity else None, None,
                          "Возвращено на сумму, руб.", None, "Кол-во" if quantity else None, None]
    if order:
        top += ["Отправление"]
        bottom += ["Номер", "Дата"]
    detail = [[i, "Synthetic", f"item-{sku}", sku, None, gross, None, sold, None, returns, None, returned, None]
              + (["SYNTH-9061", "2026-09-25"] if order else [])
              for i, (sku, gross, returns, sold, returned) in enumerate(items, 1)]
    gross = sum(x[1] for x in items)
    returns = sum(x[2] for x in items)
    return book([[f"Отчет о реализации № {doc} от 30.09.2026"],
                 ["Реализация товаров за период с 01.09.2026 по 30.09.2026"],
                 ["ID магазина", "7100"], top, bottom, *detail,
                 [None] * 5 + [gross, None, None, None, returns],
                 [None, "Итого реализовано (за вычетом возвратов) (руб.):", gross-returns+control_delta]])


def project(*raw, store="7100"):
    return build({data: read_xlsx(data) for data in raw}, store)


class BasisOzon(unittest.TestCase):
    def test_control_subtotals_and_exact_copies_are_not_added(self):
        monthly = form(False, [(86205, 1200, 0, 3, 0)])
        orders = form(True, [(86205, 400, 0, 1, None), (86205, 800, 0, 2, 0)])
        result = project(orders, monthly, orders)
        self.assertEqual(result, project(monthly, orders))
        self.assertEqual(result["period"], "2026-09")
        row, = result["rows"]
        self.assertEqual((row["sku"], row["realization"], row["retainedUnits"]), ("86205", money(D(1200)), 3))
        self.assertNotIn("costBlocked", row)
        self.assertNotIn("platformResult", row)
        self.assertTrue(any("строки 6, 7" in ref for ref in row["refs"]))

    def test_offset_mismatch_does_not_disappear_in_net(self):
        stable = (86206, 800, 0, 2, 0)
        monthly = form(False, [(86205, 1300, 300, 3, 1), stable])
        orders = form(True, [(86205, 1350, 350, 4, 2), stable])
        result = project(monthly, orders)
        self.assertEqual([row["sku"] for row in result["rows"]], ["86206"])
        self.assertIn("Исключено SKU: 1", result["note"])

    def test_partial_and_zero_value_returns_never_supply_stock_units(self):
        for refund in (300, 0):
            items = [(86205, 1200, refund, 3, 1)]
            row, = project(form(False, items), form(True, items))["rows"]
            self.assertEqual(row["realization"], money(D(1200 - refund)))
            self.assertNotIn("retainedUnits", row)
            self.assertIn(row["costBlocked"], row["missing"])

    def test_missing_fractional_or_disagreeing_counts_do_not_change_realization(self):
        good = [(86205, 1200, 0, 3, 0)]
        for count in (None, 2, 1.5, -3, "3"):
            with self.subTest(count=count):
                row, = project(form(False, good), form(True, [(86205, 1200, 0, count, 0)]))["rows"]
                self.assertEqual(row["realization"], money(D(1200)))
                self.assertNotIn("retainedUnits", row)
                self.assertIn("costBlocked", row)
        row, = project(form(False, good), ozon_form(True, 1200, 0, shop="7100"))["rows"]
        self.assertNotIn("retainedUnits", row)

    def test_existing_charge_reader_nets_storno_but_does_not_prove_platform_result(self):
        items = [(86205, 1200, 0, 3, 0)]
        monthly, orders = form(False, items), form(True, items)
        charge_rows = [
            ("1", "Вознаграждение Ozon", "Комиссия", -100, 86205, "SYNTH-9061", None),
            ("1", "Вознаграждение Ozon", "Сторно комиссии", 20, 86205, "SYNTH-9061", None),
            ("2", "Услуги доставки", "Доставка", -50, 86205, "UNKNOWN-POSTING", None),
        ]
        raw = ozon_accruals("09", "30", charge_rows)
        ledger = read_charges(read_xlsx(raw)[0], "2026-09", "7100", _shop_id, read_xlsx(orders)[0], {"86205"})
        self.assertEqual(sum(fee.signed for fee in ledger.rows), D(-80))
        self.assertEqual(ledger.uncovered, 1)
        self.assertEqual(project(monthly, orders, raw), project(monthly, orders))

    def test_invalid_or_incomplete_realization_scope_fails_closed(self):
        items = [(86205, 1200, 0, 3, 0)]
        monthly, orders = form(False, items), form(True, items)
        for inputs in ((monthly,), (monthly, form(True, items, doc=55777)),
                       (monthly, form(True, items, control_delta=1)),
                       (monthly, orders, form(True, [(86205, 1200, 0, 4, 0)]))):
            self.assertEqual(project(*inputs)["rows"], [])
        self.assertEqual(project(monthly, orders, store=None)["rows"], [])
        self.assertEqual(project(monthly, form(True, [(86205, -1200, 0, 3, 0)]))["rows"], [])

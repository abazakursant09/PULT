"""Synthetic inputs only: prove Ozon preview isolation and conflict semantics."""
from decimal import Decimal
import unittest

from tasks.native_finance.financial_rules import money
from tasks.native_finance.report_preview import build_report_preview
from tasks.native_finance.xlsx import ReportError
from test_native_finance_sku_charges import ozon_accruals, ozon_pair
from test_native_finance_sku_fixtures import book, ozon_form


STORE = "7100"


def _november(order, *, changed=False, shop=STORE, document="55210"):
    shift = 7 if changed else 0
    return ozon_form(order, 210 + shift, 10 + shift, document, month="11", end="30", shop=shop)


def _ledger(month, end, delivery, ads):
    return ozon_accruals(month, end, [
        ("synthetic-delivery", "Услуги доставки", "Доставка", -delivery, 86205, "SYNTH-9061", None),
        ("synthetic-ads", "Продвижение и реклама", "Оплата за клик", -ads, 86205, None, "3182"),
        ("synthetic-partner", "Услуги партнёров", "Доставка", -80, None, None, None),
    ])


def _base():
    return [*ozon_pair(), _ledger("09", "30", 32, 12), _ledger("10", "31", 43, 23)]


def _preview(books):
    return build_report_preview("ozon", STORE, books)


class OzonExpensePreviewTest(unittest.TestCase):
    def test_equal_net_gross_mismatch_is_structured_and_replacement_clears_it(self):
        baseline = _base()
        monthly, wrong_order = _november(False), _november(True, changed=True)
        accrual = _ledger("11", "30", 54, 34)
        books = [*baseline, monthly, wrong_order, accrual]
        result = _preview(books)
        self.assertEqual(result, _preview([*reversed(books), wrong_order]))
        for projection in ("logisticsGrowth", "adReview"):
            card = result[projection]
            self.assertEqual(card["rows"], [])
            self.assertNotIn("total", card)
            conflict = card["conflict"]
            self.assertEqual(set(conflict), {"period", "action", "refs"})
            self.assertEqual(conflict["period"], "2026-11")
            self.assertEqual(len(conflict["refs"]), 2)
            self.assertTrue(all("2026-11" in ref and "86205" not in ref for ref in conflict["refs"]))
            self.assertTrue(all("строки " in ref and "Реализовано" in ref and "Возвращено клиентом" in ref
                                for ref in conflict["refs"]))

        replaced = _preview([*baseline, monthly, _november(True), accrual])
        self.assertNotIn("conflict", replaced["logisticsGrowth"])
        self.assertNotIn("conflict", replaced["adReview"])
        self.assertEqual(replaced["logisticsGrowth"]["period"], "2026-10 → 2026-11")
        self.assertEqual(replaced["logisticsGrowth"]["total"]["before"], money(Decimal(43)))
        self.assertEqual(replaced["logisticsGrowth"]["total"]["after"], money(Decimal(54)))
        self.assertEqual(replaced["adReview"]["rows"][0]["previous"], money(Decimal(23)))
        self.assertEqual(replaced["adReview"]["rows"][0]["spent"], money(Decimal(34)))
        earlier = _preview(baseline)
        self.assertEqual(earlier["logisticsGrowth"]["period"], "2026-09 → 2026-10")
        self.assertEqual(earlier["logisticsGrowth"]["total"]["before"], money(Decimal(32)))
        self.assertEqual(earlier["logisticsGrowth"]["total"]["after"], money(Decimal(43)))
        self.assertEqual(earlier["adReview"]["rows"][0]["spent"], money(Decimal(23)))

    def test_missing_competing_or_different_documents_are_not_conflicts(self):
        monthly = _november(False)
        for november in (
            [monthly],
            [monthly, _november(True, changed=True, document="55211")],
            [monthly, _november(True), _november(True, changed=True)],
        ):
            with self.subTest(forms=len(november)):
                books = [*_base(), *november, _ledger("11", "30", 54, 34)]
                result = _preview(books)
                self.assertEqual(result, _preview(list(reversed(books))))
                for projection in ("logisticsGrowth", "adReview"):
                    self.assertNotIn("conflict", result[projection])
                    self.assertEqual(result[projection]["rows"], [])

    def test_conflict_requires_bound_sources(self):
        with self.assertRaises(ReportError):
            _preview([*_base(), _november(False, shop=None), _november(True, changed=True, shop=None)])

    def test_ambiguous_november_ledger_does_not_poison_september_and_october(self):
        bad_nov = book([
            ["Отчёт по начислениям за период с 01.11.2026 по 30.11.2026"],
            ["Период отчёта: 02.11.2026 — 30.11.2026"],
            ["ID магазина", STORE],
            ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления", "Сумма итого, руб."],
            ["synthetic-nov", "2026-11-25", "Услуги доставки", "Доставка", -54],
            ["Итого", None, None, None, -54],
        ])
        baseline = _base()
        old = _preview(baseline)
        self.assertEqual(old, _preview([*baseline, bad_nov]))
        self.assertEqual(old, _preview([bad_nov, *reversed(baseline)]))
        valid = _ledger("11", "30", 54, 34)
        for ledgers in ([bad_nov], [valid, _ledger("11", "30", 55, 35)]):
            with self.subTest(ledgers=len(ledgers)):
                files = [*baseline, _november(False), _november(True), *ledgers]
                result = _preview(files)
                self.assertEqual(result, _preview(list(reversed(files))))
                for projection in ("logisticsGrowth", "adReview"):
                    self.assertNotIn("conflict", result[projection])
                    self.assertEqual(result[projection]["rows"], [])

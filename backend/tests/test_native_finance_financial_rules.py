import unittest
from dataclasses import replace
from datetime import date
from decimal import Decimal as D

from tasks.native_finance.financial_rules import Fact, Scope, cost_growth, coverage, linked_return, money, reconcile, sku_profit
from tasks.native_finance.xlsx import ReportError


class AcrossMarketplaces(unittest.TestCase):
    def facts(self):
        for market in ("wb", "ozon", "ym"):
            yield Fact(Scope(market, "shop-1", "same-basis"), date(2026, 1, 1), date(2026, 1, 31),
                       "Summary", "doc-1", D("150.40"), "test-sku", "sale-1")

    def test_equal_or_different_independent_forms_not_added(self):
        for summary in self.facts():
            with self.subTest(market=summary.scope.market):
                detail = replace(summary, source="Details", native_id="doc-2")
                self.assertEqual(reconcile([summary, summary], [detail]).status, "clear")
                delta = reconcile([summary], [replace(detail, amount=D("129.99"))])
                self.assertEqual((delta.status, delta.amount), ("action", money(D("20.41"), True)))
                self.assertEqual(reconcile([summary], [summary]).status, "missing")
                self.assertEqual(reconcile([summary, replace(summary, amount=D(9))], [detail]).status, "missing")

    def test_scope_and_period_do_not_merge_even_at_same_amount(self):
        for summary in self.facts():
            detail = replace(summary, source="Details")
            for other in (replace(detail, scope=replace(summary.scope, store="shop-2")),
                          replace(detail, scope=replace(summary.scope, basis="gross-not-net")),
                          replace(detail, start=date(2026, 1, 2)), replace(detail, sku="other"),
                          replace(detail, amount=None)):
                self.assertEqual(reconcile([summary], [other]).status, "missing")

    def test_cost_growth_clear_and_missing(self):
        for initial in self.facts():
            later = replace(initial, start=date(2026, 2, 1), end=date(2026, 2, 28), amount=D("200.70"))
            signal = cost_growth(initial, later, D(1000), D(1200))
            self.assertEqual((signal.status, signal.amount), ("action", money(D("50.30"), True)))
            self.assertIn("нагрузки", signal.detail)
            self.assertEqual(cost_growth(initial, replace(later, amount=D(120))).status, "clear")
            self.assertEqual(cost_growth(initial, replace(later, start=date(2026, 2, 2))).status, "missing")
            self.assertNotIn("нагрузки", cost_growth(initial, later).detail)

    def test_no_assumption_of_zero_cost(self):
        for sale in self.facts():
            required = {"продвижение", "логистика"}
            expenses = {"продвижение": D(80), "логистика": D(15)}
            self.assertEqual(sku_profit(sale, expenses, None, required).status, "missing")
            self.assertEqual(sku_profit(sale, {}, D(10), required).status, "missing")
            self.assertIn("продвижение", sku_profit(sale, expenses, D(60), required).action)
            self.assertEqual(sku_profit(sale, expenses, D(20), required).status, "clear")
            self.assertEqual(sku_profit(sale, dict(expenses, ambiguous=D(0)), D(20), required).status, "missing")

    def test_cross_month_return_and_repeated_or_conflicting_event(self):
        for sale in self.facts():
            one = replace(sale, start=date(2026, 2, 1), end=date(2026, 2, 1), source="Register",
                          native_id="return-1", amount=D(70))
            copy = replace(one, source="Other representation")
            two = replace(one, native_id="return-2", amount=D(75))
            result = linked_return(sale, [one, copy, two], D("2.41"))
            self.assertEqual((result.status, result.amount), ("action", money(D("2.41"))))
            self.assertIn(money(D(145)), result.detail)
            self.assertEqual(linked_return(sale, [one], None).status, "observed")
            self.assertEqual(linked_return(sale, [one], D(0)).status, "clear")
            for rows in ([one, replace(two, amount=D(81))], [one, replace(copy, amount=D(40))],
                         [replace(one, sku="other")], [replace(one, scope=replace(one.scope, store="other"))]):
                self.assertEqual(linked_return(sale, rows, D(0)).status, "missing")



    def test_coverage_keeps_evidence_and_does_not_repeat_same_signal(self):
        sale = next(self.facts())
        one = reconcile([sale], [replace(sale, source="Details")])
        self.assertEqual(len(coverage([one, one])), 1)
        self.assertEqual(coverage([one])[0]["status"], "clear")
        self.assertNotIn(sale.scope.store, str(coverage([one])))

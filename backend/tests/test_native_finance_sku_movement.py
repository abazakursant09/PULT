import unittest
from datetime import date
from decimal import Decimal as D

from tasks.native_finance.financial_rules import money
from tasks.native_finance.sku_movement import Product, Window, compare_windows
from test_native_finance_sku_fixtures import book, ozon_form, run, wb_week, ym_files


def wb_detail(number,start,end,sold,returned):
    head = ["№ отчёта", "Дата начала отчетного периода", "Дата окончания отчетного периода",
            "Тип документа", "Обоснование для оплаты", "Код номенклатуры",
            "К перечислению Продавцу за реализованный товар"]
    return book([head,[number,start,end,"Продажа","Продажа",91505,sold],
                      [number,start,end,"Возврат","Возврат",91505,returned]])


class Movement(unittest.TestCase):
    def test_components_and_dropped_sku_are_not_invented(self):
        x = Product({"Продажи":D(100),"Возвраты":D(-14)}, {"Продажи":"1","Возвраты":"2"})
        y = Product({"Продажи":D(90),"Возвраты":D(-31)}, {"Продажи":"2","Возвраты":"3"})
        a = Window(("wb","test-shop"), date(2026,1,1), date(2026,1,31), "товар", {"sku":x,"other":x})
        b = Window(a.scope, date(2026,2,1), date(2026,2,28), a.basis, {"sku":y})
        result = compare_windows(a,b,"Не прибыль.")
        self.assertEqual((result["sku"],result["amount"],result["driver"],result["effect"]),
                         ("sku",money(D(-27)),"Возвраты",money(D(-17))))
        self.assertIn("строками: 1",result["detail"])
        self.assertEqual(compare_windows(a,Window(("wb","other"),b.start,b.end,b.basis,b.products),"")["status"],"missing")

    def test_ozon_offset_shows_both_rows_with_zero_net_gap(self):
        r = run("ozon",[ozon_form(False,1300,300),ozon_form(True,1350,350)])
        form = r["formCheck"]
        self.assertEqual((form["status"],form["sku"],form["amount"]),("observed","86205",money(D(0))))
        self.assertEqual([x["difference"] for x in form["rows"]],[money(D(50),True),money(D(-50))])
        self.assertTrue(all("строки 5" in x["beforeSource"] and "строки 5" in x["afterSource"] for x in form["rows"]))
        self.assertEqual(r["movement"]["status"],"missing")

    def test_ozon_shop_comparison_and_wrong_shop_refusal(self):
        def all_reports(newer_shop, old_shop="7100"):
            return [ozon_form(order,1300,300,shop=old_shop) for order in (False,True)] + [
                ozon_form(order,1290,430,"55200",month="10",end="31",shop=newer_shop) for order in (False,True)]
        r = run("ozon",list(reversed(all_reports("7100"))))["movement"]
        self.assertEqual((r["status"],r["sku"],r["before"],r["after"],r["amount"],r["driver"]),
                         ("action","86205",money(D(1000)),money(D(860)),money(D(-140)),"Возвраты"))
        self.assertEqual(run("ozon",all_reports("7101"))["movement"]["status"],"missing")
        self.assertEqual(run("ozon",all_reports(None))["movement"]["status"],"missing")

    def test_wb_require_independently_matching_detailed_amount(self):
        a = ("2026-11-02","2026-11-08")
        b = ("2026-11-09","2026-11-15")
        w1 = wb_week("77101","910701",*a,1000,100)
        w2 = wb_week("77102","910701",*b,840,120)
        d1,d2 = wb_detail("77101",*a,1120,120),wb_detail("77102",*b,1100,260)
        r = run("wb",[w2,d2,d1,w1,d1])["movement"]
        self.assertEqual((r["status"],r["sku"],r["amount"],r["driver"]),
                         ("action","91505",money(D(-160)),"Возвраты"),r)
        self.assertIn("Детализация WB № 77102, строки 3",r["rows"][1]["afterSource"])
        no_detail = run("wb",[w1,w2,d1])["movement"]
        self.assertEqual(no_detail["status"],"missing")
        self.assertIn("77102",no_detail["detail"])
        wrong = run("wb",[w1,w2,d1,wb_detail("77102",*b,1100,261)])["movement"]
        self.assertEqual(wrong["status"],"missing")

    def test_ym_confirmed_return_and_fail_closed_when_key_or_store_changes(self):
        r = run("ym",list(ym_files()))["movement"]
        self.assertEqual((r["status"],r["sku"],r["before"],r["after"],r["amount"]),
                         ("action","test-sku",money(D(247)),money(D("-56.50")),money(D("-303.50"))),r)
        self.assertIn("строки 6, 7, 8",r["rows"][1]["afterSource"])
        for kwargs in ({"unlinked":True},{"different_store":True}):
            self.assertEqual(run("ym",list(ym_files(**kwargs)))["movement"]["status"],"missing")

import unittest
from decimal import Decimal as D

from tasks.native_finance.financial_rules import money
from test_native_finance_sku_charges import expense_for, ozon_pair, ym_charge_fixture, ym_services
from test_native_finance_sku_fixtures import book, run


_W1 = ("2026-11-02", "2026-11-08")
_W2 = ("2026-11-09", "2026-11-15")
_W3 = ("2026-11-16", "2026-11-22")
_W4 = ("2026-11-23", "2026-11-29")


def weekly_rows(*weeks, shop_header="ID магазина"):
    header=["№ отчёта","Тип отчёта","Дата начала","Дата конца","Валюта",shop_header,
            "Продажа","К перечислению за товар","Стоимость доставки","Итого к оплате"]
    return book([header,*[
        [doc,"Основной",*period,"RUB",shop,net,net,90,net-90] for doc,period,net,shop in weeks
    ]])


def wb_detail(doc,period,gross,refund,*,shop=None, namespace="ID магазина"):
    extra=[namespace] if shop else []
    owner=[shop] if shop else []
    return book([
        ["№ отчёта","Дата начала отчетного периода","Дата окончания отчетного периода",
         "Тип документа","Обоснование для оплаты","Код номенклатуры",
         "К перечислению Продавцу за реализованный товар",*extra],
        [doc,*period,"Продажа","Продажа",91505,gross,*owner],
        [doc,*period,"Возврат","Возврат",91505,refund,*owner],
    ])


def ozon_taxonomy(rows,*,shop="7100"):
    return book([
        ["Отчёт по начислениям за период с 01.10.2026 по 31.10.2026"],
        ["ID магазина",shop],
        ["ID начисления","Дата начисления","Группа услуг","Тип начисления","Сумма итого, руб.","SKU",
         "Номер отправления","Тип идентификатора начисления"],
        *[[raw,"2026-10-25","Вознаграждение Ozon","Вознаграждение за продажу",value,sku,explicit,typed]
          for raw,value,sku,explicit,typed in rows],
        ["Итого",None,None,None,sum(r[1] for r in rows)],
    ])


class SourceAdmission(unittest.TestCase):
    def test_wb_pair_comes_from_details_not_last_weeks_of_summary(self):
        long=weekly_rows(("77101",_W1,1000,"910701"),("77102",_W2,840,"910701"),
                         ("77103",_W3,2000,"910777"),("77104",_W4,2500,"910777"))
        a,b=wb_detail("77101",_W1,1120,120),wb_detail("77102",_W2,1100,260)
        r=run("wb",[b,long,a,a])["movement"]
        self.assertEqual((r["status"],r["sku"],r["amount"]),("action","91505",money(D(-160))))
        self.assertEqual((r["beforePeriod"],r["afterPeriod"]),("02.11.2026–08.11.2026","09.11.2026–15.11.2026"))
        different_dates=wb_detail("77102",_W3,1100,260)
        not_bound=run("wb",[long,a,different_dates])["movement"]
        self.assertEqual(not_bound["status"],"missing")
        self.assertIn("не сошлась со сводкой",not_bound["detail"])

    def test_wb_explicit_shop_in_detail_can_bind_a_summary_without_shop(self):
        paper=weekly_rows(("77101",_W1,1000,"Юрлицо А"),("77102",_W2,840,"Юрлицо Б"),shop_header="Юридическое лицо")
        a=wb_detail("77101",_W1,1120,120,shop="910701")
        same=wb_detail("77102",_W2,1100,260,shop="910701")
        self.assertEqual(run("wb",[paper,a,same])["movement"]["status"],"action")
        for b in (wb_detail("77102",_W2,1100,260),
                  wb_detail("77102",_W2,1100,260,shop="910702"),
                  wb_detail("77102",_W2,1100,260,shop="910701",namespace="ID кабинета")):
            missing=run("wb",[paper,a,b])["movement"]
            self.assertEqual(missing["status"],"missing",missing)
            self.assertIn("общий магазин не подтверждён",missing["detail"])
        same_legal=weekly_rows(("77101",_W1,1000,"Один текст"),("77102",_W2,840,"Один текст"),shop_header="Юридическое лицо")
        r=run("wb",[same_legal,wb_detail("77101",_W1,1120,120),wb_detail("77102",_W2,1100,260)])["movement"]
        self.assertEqual(r["status"],"missing")

    def test_wb_multiple_adjacent_options_are_not_ranked_automatically(self):
        long=weekly_rows(("77101",_W1,1000,"910701"),("77102",_W2,840,"910701"),("77103",_W3,710,"910701"))
        r=run("wb",[long,wb_detail("77101",_W1,1120,120),wb_detail("77102",_W2,1100,260),
                    wb_detail("77103",_W3,900,190)])["movement"]
        self.assertEqual(r["status"],"missing")
        self.assertIn("№ 77101 и № 77102",r["detail"])
        self.assertIn("№ 77102 и № 77103",r["detail"])

    def test_wb_partial_overlap_blocks_a_false_full_week(self):
        long=weekly_rows(("77101",_W1,1000,"910701"),("77102",_W2,840,"910701"),
                         ("77300",("2026-11-04","2026-11-08"),54,"910701"))
        r=run("wb",[long,wb_detail("77101",_W1,1120,120),wb_detail("77102",_W2,1100,260)])["movement"]
        self.assertEqual(r["status"],"missing")
        self.assertIn("пересекающийся основной отчёт",r["detail"])

    def test_ozon_equal_polymorphic_ids_belong_to_different_namespaces(self):
        ledger=ozon_taxonomy([
            ("SYNTH-9061",-50,86205,None,"Отправление"),
            ("SYNTH-9061",-50,86205,None,"Заказ"),
            ("SYNTH-9061",-50,86205,None,"Поставка"),
            ("SYNTH-9061",-50,86205,None,"Период подписки"),
            ("SYNTH-9061",-50,86205,None,None),
            ("WRONG",-50,86205,"SYNTH-9061","Отправление"),
            ("SYNTH-9061",-50,86206,None,"Отправление"),
        ])
        r=run("ozon",[*ozon_pair(),ledger])
        commission=expense_for(r,"Комиссия")
        self.assertEqual(commission["after"]["amount"],money(D(50)))
        self.assertEqual(commission["after"]["linked"],1)
        self.assertEqual(r["movement"]["charges"]["uncovered"],6)
        other_shop=ozon_taxonomy([("SYNTH-9061",-50,86205,None,"Отправление")],shop="7300")
        self.assertIsNone(expense_for(run("ozon",[*ozon_pair(),other_shop]),"Комиссия")["after"])

    def test_ym_other_shop_or_second_service_version_cannot_fill_gaps(self):
        fixture=ym_charge_fixture()
        extra=ym_services("2026-05","2026-05-03",[("Размещение товаров",25,"703","test-sku")])
        same_cost_other_shop=ym_services("2026-05","2026-05-03",[("Размещение товаров",45,"703","test-sku")],shop="910704")
        for docs in ([*fixture,extra],[*fixture[:-1],same_cost_other_shop]):
            r=run("ym",docs)
            self.assertEqual(r["movement"]["status"],"missing")
            self.assertNotIn("charges",r["movement"])
        same_amount_wrong_order=ym_services("2026-05","2026-05-03",[("Размещение товаров",45,"704","test-sku"),
                                                                    ("Буст продаж",22,"704","test-sku")])
        r=run("ym",[*fixture[:-1],same_amount_wrong_order])
        self.assertIsNone(expense_for(r,"Комиссия")["after"])
        self.assertIsNone(expense_for(r,"Реклама")["after"])
        self.assertEqual(r["movement"]["amount"],money(D("-303.50")))

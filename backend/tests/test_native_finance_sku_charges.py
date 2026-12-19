import unittest
from decimal import Decimal as D

from tasks.native_finance.financial_rules import money
from test_native_finance_sku_fixtures import book, ozon_form, run, wb_week, ym_files


def expense_for(result, kind):
    return next(row for row in result["movement"]["charges"]["components"] if row["category"] == kind)


def ozon_accruals(month, end, rows, shop="7100", *, filtered=False, wrong_total=False,
                 amount_header="Сумма итого, руб.", period_caption=None):
    return book([
        [period_caption if period_caption is not None
         else f"Отчёт по начислениям за период с 01.{month}.2026 по {end}.{month}.2026"],
        ["ID магазина", shop],
        *([["Фильтр: логистика"]] if filtered else []),
        ["ID начисления","Дата начисления","Группа услуг","Тип начисления",amount_header,"SKU",
         "Номер отправления","ID кампании"],
        *[[event,f"2026-{month}-25",group,kind,value,sku,posting,campaign]
          for event,group,kind,value,sku,posting,campaign in rows],
        ["Итого",None,None,None,sum(r[3] for r in rows)+(1 if wrong_total else 0)],
    ])


def ozon_pair():
    return ([ozon_form(order,1300,300,shop="7100") for order in (False,True)] +
            [ozon_form(order,1290,430,"55200",month="10",end="31",shop="7100") for order in (False,True)])


def wb_detail(number,start,end,sold,returned,shipping,wrong=False):
    head = ["№ отчёта","Дата начала отчетного периода","Дата окончания отчетного периода",
            "Тип документа","Обоснование для оплаты","Код номенклатуры",
            "К перечислению Продавцу за реализованный товар","Услуги по доставке товара покупателю","Srid"]
    return book([head,[number,start,end,"Продажа","Продажа",91505,sold,None,"sale-1"],
                      [number,start,end,"Возврат","Возврат",91505,returned,None,"return-1"],
                      [number,start,end,None,"Логистика",91505,None,shipping,"other" if wrong else "sale-1"],
                      [number,start,end,None,"Удержание",91505,None,None,"sale-1"]])


def ym_services(month, day, lines, *, shop="910703"):
    return book([
        ["Месяц отчета",month],["Без фильтров"],["По дате оказания услуги"],
        ["Информация о бизнесе/ID магазинов","Информация об услуге/Услуга",
         "Информация об услуге/Дата оказания услуги","Информация об услуге/Стоимость услуги",
         "Информация об услуге/Дата формирования акта","Номер заказа","Ваш SKU"],
        *[[shop,service,day,value,day,order,sku] for service,value,order,sku in lines],
        ["Итого",None,None,sum(x[1] for x in lines)],
    ])


def ym_charge_fixture():
    apr_net,apr_orders,_,may_net,may_orders,_ = ym_files()
    a = ym_services("2026-04","2026-04-30",[("Доставка",50,"701","test-sku"),
                    ("Размещение товаров",40,"701","test-sku"),("Буст продаж",21,"702","test-sku")])
    b = ym_services("2026-05","2026-05-03",[("Доставка",80,"703","test-sku"),
                    ("Доставка",-10,"703","test-sku"),("Размещение товаров",45,"703","test-sku"),
                    ("Буст продаж",22,"703","test-sku"),("Доставка",80,"704","test-sku"),
                    ("Доставка",80,"703","other-sku"),("Подписки",22,None,None)])
    return [apr_net,apr_orders,may_net,may_orders,a,b]


class Charges(unittest.TestCase):
    def test_ozon_signed_fee_sources_and_refusal_to_guess(self):
        first = [
            ("1","Вознаграждение Ozon","Вознаграждение за продажу",-100,86205,"SYNTH-9061",None),
            ("1","Вознаграждение Ozon","Сторно вознаграждения",20,86205,"SYNTH-9061",None),
            ("2","Услуги доставки","Доставка",-50,86205,"SYNTH-9061",None),
            ("3","Продвижение и реклама","Оплата за клик",-30,86205,None,"3182"),
            ("4","Продвижение и реклама","Другое списание",-30,86205,None,None),
            ("5","Услуги доставки","Доставка",-50,86205,"WRONG-POSTING",None),
            ("6","Услуги доставки","Доставка",-50,86206,"SYNTH-9061",None),
        ]
        second = [("7","Вознаграждение Ozon","Комиссия",-105,86205,"SYNTH-9061",None)]
        a = ozon_accruals("09","30",first)
        b = ozon_accruals("10","31",second)
        r = run("ozon",[*ozon_pair(),a,b,a])
        commission = expense_for(r,"Комиссия")
        self.assertEqual((commission["before"]["debits"],commission["before"]["credits"],
                          commission["before"]["amount"],commission["difference"]),
                         (money(D(100)),money(D(20)),money(D(80)),money(D(25),True)),commission)
        self.assertEqual(expense_for(r,"Реклама")["before"]["skuOnly"],1)
        self.assertEqual(expense_for(r,"Логистика")["before"]["amount"],money(D(50)))
        self.assertIsNone(expense_for(r,"Логистика")["difference"])
        self.assertEqual(r["movement"]["charges"]["uncovered"],3)

    def test_ozon_version_filter_store_and_indistinguishable_lines(self):
        line = ("1","Вознаграждение Ozon","Комиссия",-100,86205,"SYNTH-9061",None)
        for inputs in ([ozon_accruals("10","31",[line],shop="7200")],
                       [ozon_accruals("10","31",[line],filtered=True)],
                       [ozon_accruals("10","31",[line],wrong_total=True)],
                       [ozon_accruals("10","31",[line,line])],
                       [ozon_accruals("10","31",[line]),ozon_accruals("10","31",[(*line[:3],-90,*line[4:])])]):
            r = run("ozon",[*ozon_pair(),*inputs])
            self.assertIsNone(expense_for(r,"Комиссия")["after"],inputs)
            self.assertEqual(r["movement"]["amount"],money(D(-140)))

    def test_ozon_conflicting_accrual_total_blocks_only_its_month_in_either_order(self):
        line = ("1","Вознаграждение Ozon","Комиссия",-100,86205,"SYNTH-9061",None)
        previous = ozon_accruals("09","30",[line])
        valid = ozon_accruals("10","31",[line])
        conflicting = ozon_accruals("10","31",[line],wrong_total=True)
        for first, second in ((valid,conflicting),(conflicting,valid)):
            with self.subTest(valid_first=first == valid):
                result = run("ozon",[*ozon_pair(),previous,first,second])
                charge = expense_for(result,"Комиссия")
                self.assertIsNone(charge["after"])
                self.assertEqual(charge["before"]["amount"],money(D(100)))
                self.assertEqual(result["movement"]["amount"],money(D(-140)))

    def test_ozon_unsupported_column_only_blocks_a_compatible_month(self):
        line = ("1", "Вознаграждение Ozon", "Комиссия", -100, 86205, "SYNTH-9061", None)
        reports = [*ozon_pair(), ozon_accruals("09", "30", [line]), ozon_accruals("10", "31", [line])]
        value = money(D(100))
        invalid = "Неподдерживаемая колонка суммы"
        for month, end, caption, expected in (
            ("11", "30", None, [value, value]),
            ("10", "31", None, [value, None]),
            ("11", "30", "Отчёт по начислениям", [None, None]),
        ):
            malformed = ozon_accruals(month, end, [line], amount_header=invalid, period_caption=caption)
            for first in (False, True):
                with self.subTest(month=month, caption=caption, first=first):
                    books = [malformed, *reports] if first else [*reports, malformed]
                    result = run("ozon", books)
                    charge = expense_for(result, "Комиссия")
                    self.assertEqual([charge[key]["amount"] if charge[key] else None
                                      for key in ("before", "after")], expected)
                    self.assertEqual(result["movement"]["amount"], money(D(-140)))

    def test_wb_existing_commission_not_subtracted_again(self):
        a,b = ("2026-11-02","2026-11-08"),("2026-11-09","2026-11-15")
        input_files = [wb_week("77101","910701",*a,1000,100),wb_week("77102","910701",*b,840,120),
                       wb_detail("77101",*a,1120,120,40)]
        r = run("wb",[*input_files,wb_detail("77102",*b,1100,260,70)])
        self.assertEqual(r["movement"]["amount"],money(D(-160)))
        self.assertEqual(r["movement"]["charges"]["excluded"],["Комиссия"])
        self.assertEqual(expense_for(r,"Логистика")["difference"],money(D(30),True))
        self.assertIsNone(expense_for(r,"Реклама")["after"])
        wrong = run("wb",[*input_files,wb_detail("77102",*b,1100,260,40,wrong=True)])
        self.assertIsNone(expense_for(wrong,"Логистика")["after"])

    def test_existing_charges_in_nonadjacent_months_do_not_make_a_trend(self):
        reports = ([ozon_form(order,1300,300,shop="7100") for order in (False,True)] +
                   [ozon_form(order,1290,430,"55200",month="11",shop="7100") for order in (False,True)])
        line = ("1","Вознаграждение Ozon","Комиссия",-100,86205,"SYNTH-9061",None)
        r = run("ozon",[*reports,ozon_accruals("09","30",[line]),ozon_accruals("11","30",[line])])
        commission = expense_for(r,"Комиссия")
        self.assertIsNotNone(commission["before"])
        self.assertIsNotNone(commission["after"])
        self.assertIsNone(commission["difference"])

    def test_ym_signed_service_and_explicit_order_sku_pair(self):
        r = run("ym",ym_charge_fixture())
        shipping = expense_for(r,"Логистика")
        self.assertEqual((shipping["before"]["amount"],shipping["after"]["amount"],shipping["after"]["credits"],
                          shipping["difference"]),(money(D(50)),money(D(70)),money(D(10)),money(D(20),True)),r)
        self.assertEqual(expense_for(r,"Реклама")["difference"],money(D(1),True))
        self.assertEqual(r["movement"]["charges"]["uncovered"],2)
        self.assertEqual(r["movement"]["amount"],money(D("-303.50")))

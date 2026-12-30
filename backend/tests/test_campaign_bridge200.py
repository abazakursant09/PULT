"""Synthetic extension of the existing Ozon accruals form."""
import pytest

from test_native_finance_sku_fixtures import book
from tasks.native_finance.campaign_bridge200 import project
from tasks.native_finance.xlsx import read_xlsx


def _rows():
    rows = [
        ["Отчёт по начислениям за период с 01.07.2024 по 31.07.2024"],
        ["ID магазина", "7100"],
        ["ID начисления", "Дата начисления", "Группа услуг", "Тип начисления", "Сумма итого, руб.",
         "SKU", "ID кампании", "ID позиции выкупа", "ID операции", "Срез возвратов",
         "Выкуплено после возвратов", "Себестоимость остатка выкупов", "Общий лимит рекламы",
         "Контроль ID позиции", "Контроль реализации нетто", "Контроль расхода кампании",
         "Контроль ID Комиссия", "Контроль суммы Комиссия",
         "Контроль ID Логистика", "Контроль суммы Логистика",
         "Контроль ID Реклама", "Контроль суммы Реклама",
         "Контроль ID Прочие удержания и компенсации", "Контроль суммы Прочие удержания и компенсации"],
    ]
    for cid, sku, gross, returned, ad, net in [
            ("101", 42, 90, 30, 10, 60), ("102", 43, 70, 0, 20, 70)]:
        def add(key, group, kind, value):
            rows.append([key + cid, "2024-07-20", group, kind, value, sku, cid, "p" + cid, key + cid])
        add("s", "Продажи", "Выручка", gross)
        rows[-1].extend(["2024-08-15", 2, 30, 15, "p" + cid, net, ad, "нет", 0,
                         "l" + cid, 5, "a" + cid, ad, "нет", 0])
        if returned:
            add("r", "Возвраты", "Возврат выручки", -returned)
        add("l", "Услуги доставки", "Логистика", -5)
        add("a", "Продвижение и реклама", "Оплата за клик", -ad)
    rows.append(["Итого", None, None, None, 90])
    return rows


_EXTRA = _rows()[2][9:]


def _proof(cid, net, spend):
    return ["2024-08-15", 2, 30, 15, "p" + cid, net, spend, "нет", 0, "нет", 0,
            "a" + cid, spend, "нет", 0]


def _extended_rows(market):
    cases = [("101", 321, 60, 10), ("102", 322, 70, 20)]
    if market == "yandex":
        return [[["Месяц отчета", "2024-07"], ["Без фильтров"], ["По дате оказания услуги"],
                 ["Информация о бизнесе/ID магазинов", "Информация об услуге/Услуга",
                  "Информация об услуге/Дата оказания услуги", "Информация об услуге/Стоимость услуги",
                  "Информация об услуге/Дата формирования акта", "Номер заказа", "Ваш SKU",
                  "ID кампании", "ID позиции выкупа", "ID операции", "Контроль номера заказа",
                  "Реализация после возвратов", *_EXTRA],
                 *[["910703", "Буст продаж", "2024-07-20", spend, "2024-07-21", "7" + cid, str(sku),
                    cid, "p" + cid, "a" + cid, "7" + cid, net, *_proof(cid, net, spend)]
                   for cid, sku, net, spend in cases],
                 ["Итого", None, None, 30]]]
    summary = [
        ["Номер отчёта", "Тип отчёта", "Дата начала", "Дата конца", "Валюта", "ID магазина",
         "Продажа", "К перечислению за товар", "Стоимость доставки", "Стоимость хранения",
         "Стоимость обработки товара", "Общая сумма штрафов", "Итого к оплате", "Прочие удержания/выплаты"],
        ["501", "Основной", "2024-02-05", "2024-02-11", "RUB", "7100", 130, 130, 0, 0, 0, 0, 100, 30]]
    detail = [["Номер отчёта", "Дата начала отчетного периода", "Дата окончания отчетного периода",
               "Тип отчёта", "ID магазина", "Валюта", "Тип документа", "Обоснование для оплаты",
               "Код номенклатуры", "К перечислению Продавцу за реализованный товар", "Удержания",
               "Виды логистики, штрафов и корректировок", "Номер операции", "Srid",
               "Услуги по доставке товара покупателю", "ID кампании", *_EXTRA]]
    p = ["501", "2024-02-05", "2024-02-11", "Основной", "7100", "RUB"]
    for cid, sku, net, spend in cases:
        detail.append([*p, "Продажа", "Продажа", sku, net, None, None, "s" + cid, "p" + cid,
                       None, cid, *_proof(cid, net, spend)])
        detail.append([*p, None, "Удержание", sku, None, spend, "ВБ.Продвижение", "a" + cid,
                       "p" + cid, None, cid])
    return [summary, detail]


def example(market):
    if market in ("wildberries", "yandex"):
        return [book(rows) for rows in _extended_rows(market)]
    return [book(_rows())] if market == "ozon" else None


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_admitted(market):
    from test_selfservice import read
    files = example(market)
    preview = read(market, files)
    assert preview["intake"]["market"] == market
    shop = "910703" if market == "yandex" else "7100"
    result = project(market, shop, {f: read_xlsx(f) for f in files}, preview)
    assert result["status"] == "ok", result
    assert preview["insights"]["campaign"]["status"] == "ok"
    assert preview["insights"]["campaign"]["lines"] == result["lines"]
    assert result["refs"]
    if market != "ozon":
        assert "предел 15,00" in result["lines"][1]
        assert "предел 20,00" in result["lines"][2]
        assert "лимит теста 5,00" in result["lines"][2]


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_plain_report_keeps_other_insights(market):
    from test_selfservice import read, reports
    files, _ = reports(market)
    preview = read(market, files)
    assert preview["insights"]["campaign"]["status"] == "hold"
    assert not preview["insights"]["campaign"]["refs"]
    assert "itemAudit" in preview and {"delivery", "funnel"} <= preview["insights"].keys()


@pytest.mark.parametrize("market", ["wildberries", "yandex"])
@pytest.mark.parametrize("case", ["missing", "control", "position", "duplicate", "shop"])
def test_reject_extension(market, case):
    sheets = _extended_rows(market)
    rows = sheets[-1]
    i = 0 if market == "wildberries" else 3
    h, sale = rows[i:i+2]
    shop = "7100" if i == 0 else "910703"
    if case == "missing":
        rows[i] = h[:h.index("ID кампании")]
    elif case == "control":
        sale[h.index("Контроль суммы Реклама")] = "10,01"
    elif case == "position":
        sale[h.index("Контроль ID позиции")] = "p102"
    elif case == "duplicate":
        rows.insert(i+1, sale)
    else:
        shop = "9999"
    files = [book(sheet) for sheet in sheets]
    result = project(market, shop, {f: read_xlsx(f) for f in files}, {})
    assert result["status"] == "hold" and result["lines"] and not result["refs"]


def _run(files):
    return project("ozon", "7100", {f: read_xlsx(f) for f in files}, {})


def test_partial_return_and_budget():
    files = example("ozon")
    result = _run(files)
    assert result["status"] == "ok", result
    assert result == _run(files + files)
    assert len(result["refs"]) == 7
    first, second = result["lines"][1:3]
    assert "101" in first and "предел 12,50" in first and "лимит теста 10,00" in first
    assert "102" in second and "предел 17,50" in second and "лимит теста 5,00" in second
    assert "не прогноз" in result["lines"][-1]


@pytest.mark.parametrize("line,col,value", [(3, 14, "59,99"), (3, 21, "9,99"), (4, 7, "p102"),
                                             (6, 8, "l101"), (3, 11, None), (7, 12, 14)])
def test_bad_proof(line, col, value):
    rows = _rows()
    rows[line][col] = value
    result = _run([book(rows)])
    assert result["status"] == "hold" and result["lines"] and not result["refs"]


def test_repeated_operation():
    rows = _rows()
    rows.insert(-1, rows[6])
    assert _run([book(rows)]) == _run(example("ozon"))


def test_missing_extension():
    rows = _rows()
    assert "ID позиции выкупа" in _run([book([row[:7] for row in rows])])["lines"][0]

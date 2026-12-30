from tasks.native_finance.wb219 import extract
from tasks.native_finance.xlsx import read_xlsx
from test_native_finance_sku_fixtures import book
from test_selfservice import read


def _detail(doc, start, end, op, sold=2, cause=None,returned=1):
    prefix = [doc, start, end, "Основной", "7100", "RUB"]
    order = f"synthetic-{doc}"
    return book([
        ["Номер отчёта", "Дата начала отчетного периода", "Дата окончания отчетного периода",
         "Тип отчёта", "ID магазина", "Валюта", "Тип документа", "Обоснование для оплаты",
         "Код номенклатуры", "К перечислению Продавцу за реализованный товар",
         "Количество", "Srid", "RRD ID", "Дата продажи"]+(['Причина возврата'] if cause else []),
        [*prefix, "Продажа", "Продажа", 321, "1200.25", sold, order, int(doc), start],
        [*prefix, "Возврат", "Возврат", 321, "200.25", returned, order, op, start]+([cause] if cause else []),
    ])


def sample219(sold=2,cause=None,windows=None,returned=(1,1)):
    files = []
    for doc, start, end in windows or (("501", "2024-02-05", "2024-02-11"),
                            ("502", "2024-02-12", "2024-02-18")):
        files.append(book([
            ["Номер отчёта", "Тип отчёта", "Дата начала", "Дата конца", "Валюта",
             "ID магазина", "Продажа", "К перечислению за товар", "Стоимость доставки",
             "Стоимость хранения", "Стоимость обработки товара", "Общая сумма штрафов",
             "Итого к оплате", "Прочие удержания/выплаты"],
            [doc, "Основной", start, end, "RUB", "7100", 1200, 1000, 0, 0, 0, 0, 1000, 0],
        ]))
        files.append(_detail(doc, start, end, int(doc) + 1000,sold,cause,returned[len(files)//2]))
    return files


def test_admission_and_physical_returns():
    files = sample219()
    preview = read("wildberries", files, shop="7100")
    assert preview["intake"]["periods"] == ["2024-02-05/2024-02-11", "2024-02-12/2024-02-18"]
    books = {raw: read_xlsx(raw) for raw in files}
    first, second = extract(books, preview, "7100")
    assert first == dict(
        salesCheck=4,
        ref="Файл 2, лист 1, строка 3", sku="321", order="synthetic-501", id="1501",
        qty=1, amount=20025, forward=None, reverse=None,
        label="Удержание WB за возвращённый товар после комиссии WB (не возврат денег покупателю)",
    )
    assert second == dict(first, ref="Файл 4, лист 1, строка 3", order="synthetic-502", id="1502")
    assert extract(books, preview, "7200") == []


def test_reused_rrd_is_not_replaced_by_srid_or_row_number():
    raw = _detail("501", "2024-02-05", "2024-02-11", 501)
    event, = extract({raw: read_xlsx(raw)}, {}, "7100")
    assert event["order"] == "synthetic-501"
    assert event["id"] is event["amount"] is None

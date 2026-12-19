"""In-memory synthetic OOXML fixtures. No seller reports or local paths."""

from decimal import Decimal as D
from io import BytesIO
from xml.sax.saxutils import escape
from zipfile import ZIP_DEFLATED, ZipFile

from tasks.native_finance.sku_report import analyze_sku_reports

NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def _column_name(position):
    letters = ""
    while position:
        position, last = divmod(position - 1, 26)
        letters = chr(65 + last) + letters
    return letters


def _book(*sheets, xml_prefix=""):
    """Write independent minimal OOXML fixtures; maps and totals are not copied from parser code."""
    data = BytesIO()
    with ZipFile(data, "w", ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml",
                   '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Override PartName="/xl/workbook.xml" '
                   'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                   '</Types>')
        ref = "".join(f'<sheet name="Report{i}" sheetId="{i}" r:id="r{i}"/>' for i in range(1, len(sheets) + 1))
        z.writestr("xl/workbook.xml", f'<workbook xmlns="{NS}" xmlns:r="{REL}"><sheets>{ref}</sheets></workbook>')
        rel = "".join(f'<Relationship Id="r{i}" Type="{REL}/worksheet" Target="worksheets/sheet{i}.xml"/>'
                      for i in range(1, len(sheets) + 1))
        z.writestr("xl/_rels/workbook.xml.rels",
                   f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">{rel}</Relationships>')
        for i, rows in enumerate(sheets, 1):
            bits = []
            for n, row in enumerate(rows, 1):
                bits.append(f'<row r="{n}">')
                for j, v in enumerate(row):
                    ref = f"{_column_name(j + 1)}{n}"
                    if v is None:
                        continue
                    if isinstance(v, tuple):
                        bits.append(f'<c r="{ref}"><f>SUM(F16:F23)</f><v>{v[0]}</v></c>')
                    elif isinstance(v, (int, float)):
                        bits.append(f'<c r="{ref}"><v>{v}</v></c>')
                    else:
                        bits.append(f'<c r="{ref}" t="inlineStr"><is><t>{escape(v)}</t></is></c>')
                bits.append("</row>")
            z.writestr(f"xl/worksheets/sheet{i}.xml",
                       f'{xml_prefix}<worksheet xmlns="{NS}"><sheetData>{"".join(bits)}</sheetData></worksheet>')
    return data.getvalue()


book = _book


def wb_week(number, store, start, end, goods, shipping):
    return book([
        ["№ отчёта", "Тип отчёта", "Дата начала", "Дата конца", "Валюта", "ID магазина",
         "Продажа", "К перечислению за товар", "Стоимость доставки", "Итого к оплате"],
        [number, "Основной", start, end, "RUB", store, goods, goods, shipping, goods-shipping],
    ])


def ozon_form(order, gross, returned, statement="55190", *, month="09", end="30", shop=None):
    head = ["№ п/п", "Название товара", "Артикул", "SKU", "Штрих-код товара",
            "Реализовано", None, None, None, "Возвращено клиентом"]
    cols = [None] * 5 + ["Реализовано на сумму, руб.", None, None, None, "Возвращено на сумму, руб."]
    item = [1, "Тестовый товар", "test-other", 86205, None, gross, None, None, None, returned]
    if order:
        head.append("Отправление")
        cols.extend(["Номер", "Дата"])
        item.extend(["SYNTH-9061", f"2026-{month}-25"])
    return book([[f"Отчет о реализации № {statement} от {end}.{month}.2026"],
                 [f"Реализация товаров за период с 01.{month}.2026 по {end}.{month}.2026"],
                 *([["ID магазина", shop]] if shop else []),
                 head, cols, item,
                 [None]*5 + [gross, None, None, None, returned],
                 [None, "Итого реализовано (за вычетом возвратов) (руб.):", gross-returned],
                 [None, "Тестовый поставщик"] + [None]*7 + ["Тестовая площадка"],
                 [None, "М.П."] + [None]*7 + ["М.П."]])


_YM_TEMPLATE = [('2025-12/ym_netting.xlsx',
  [['Месяц отчета', '2025-12'],
   ['Без фильтров'],
   ['По дате транзакции'],
   ['ID транзакции',
    'ID магазинов',
    'Сумма транзакции',
    'Тип транзакции',
    'Дата транзакции',
    'Источник транзакции',
    'Номер заказа или отгрузки',
    'Ваш SKU',
    'Номер платежного поручения',
    'Дата платежного поручения'],
   ['d1',
    '42',
    '12.35',
    'Начисление',
    '2025-12-31',
    'Платеж покупателя',
    '701',
    'test-sku',
    '801',
    '2025-12-31'],
   ['d2',
    '42',
    '12.35',
    'Начисление',
    '2025-12-31',
    'Платеж покупателя',
    '702',
    'test-sku',
    '802',
    '2025-12-31'],
   ['d3', '42', '1.05', 'Начисление', '2025-12-31', 'Компенсация за скидку'],
   ['d4', '42', '2.40', 'Удержание', '2025-12-31', 'Оплата услуг Маркета'],
   ['d1',
    '42',
    '12.35',
    'Начисление',
    '2025-12-31',
    'Платеж покупателя',
    '701',
    'test-sku',
    '801',
    '2025-12-31'],
   ['Итого', None, '23.35']]),
 ('2025-12/ym_orders.xlsx',
  [['Номер заказа',
    'ID магазинов',
    'Ваш SKU',
    'Цена продажи (за шт.)',
    'Передано в доставку',
    'Платёж покупателя/Номер платежного поручения',
    'Платёж покупателя/Сумма платежа',
    'Платёж покупателя/Дата платежного поручения'],
   ['701', '42', 'test-sku', '16.30', '2', '801', '12.35', '2025-12-31'],
   ['702', '42', 'test-sku', '14.20', '1', '802', '12.35', '2025-12-31']]),
 ('2025-12/ym_services.xlsx',
  [['Месяц отчета', '2025-12'],
   ['Без фильтров'],
   ['По дате оказания услуги'],
   ['Информация о бизнесе/ID магазинов',
    'Информация об услуге/Услуга',
    'Информация об услуге/Дата оказания услуги',
    'Информация об услуге/Стоимость услуги',
    'Информация об услуге/Дата формирования акта'],
   ['42', 'Подписки', '2025-12-31', '1.55'],
   ['42', 'Доставка', '2025-12-31', '1.25'],
   ['Итого', None, None, '2.80']]),
 ('2026-01/ym_netting.xlsx',
  [['Месяц отчета', '2026-01'],
   ['Без фильтров'],
   ['По дате транзакции'],
   ['ID транзакции',
    'ID магазинов',
    'Сумма транзакции',
    'Тип транзакции',
    'Дата транзакции',
    'Источник транзакции',
    'Номер заказа или отгрузки',
    'Ваш SKU',
    'Номер платежного поручения',
    'Дата платежного поручения'],
   ['j1',
    '42',
    '8.90',
    'Начисление',
    '2026-01-03',
    'Платеж покупателя',
    '703',
    'test-sku',
    '803',
    '2026-01-03'],
   ['j2',
    '42',
    '-3.10',
    'Возврат',
    '2026-01-03',
    'Возврат платежа покупателя',
    '701',
    'test-sku',
    '801',
    '2025-12-31'],
   ['j3',
    '42',
    '9.25',
    'Удержание',
    '2026-01-03',
    'Возврат платежа покупателя',
    '701',
    'test-sku',
    '801',
    '2025-12-31'],
   ['j4',
    '42',
    '-2.20',
    'Возврат',
    '2026-01-03',
    'Возврат платежа покупателя',
    '702',
    'test-sku',
    '802',
    '2025-12-31'],
   ['j5', '42', '0.60', 'Удержание', '2026-01-03', 'Оплата услуг Маркета'],
   ['Итого', None, '-6.25']]),
 ('2026-01/ym_orders.xlsx',
  [['Номер заказа',
    'ID магазинов',
    'Ваш SKU',
    'Цена продажи (за шт.)',
    'Передано в доставку',
    'Платёж покупателя/Номер платежного поручения',
    'Платёж покупателя/Сумма платежа',
    'Платёж покупателя/Дата платежного поручения'],
   ['703', '42', 'test-sku', '10.15', '1', '803', '8.90', '2026-01-03']]),
 ('2026-01/ym_services.xlsx',
  [['Месяц отчета', '2026-01'],
   ['Без фильтров'],
   ['По дате оказания услуги'],
   ['Информация о бизнесе/ID магазинов',
    'Информация об услуге/Услуга',
    'Информация об услуге/Дата оказания услуги',
    'Информация об услуге/Стоимость услуги',
    'Информация об услуге/Дата формирования акта'],
   ['42', 'Доставка', '2026-01-03', '1.75'],
   ['Итого', None, None, '1.75']])]


def ym_files(*, unlinked=False, different_store=False):
    for name, original in _YM_TEMPLATE:
        kind = name.rsplit("/", 1)[1]
        old = name.startswith("2025-12/")
        store_col = 2 if kind in {"ym_orders.xlsx", "ym_netting.xlsx"} else 1
        value_cols = {"ym_orders.xlsx": (4, 7), "ym_netting.xlsx": (3,), "ym_services.xlsx": (4,)}[kind]
        rows = []
        for index, values in enumerate(original, 1):
            row = dict(enumerate(values, 1))
            for col, value in list(row.items()):
                if isinstance(value, str):
                    row[col] = (value.replace("2025-12-31", "2026-04-30").replace("2026-01-03", "2026-05-03")
                                .replace("2025-12", "2026-04").replace("2026-01", "2026-05"))
            if row.get(store_col) == "42":
                row[store_col] = "910703" if old or not different_store else "910704"
            for col in value_cols:
                value = row.get(col)
                if isinstance(value, str):
                    try:
                        row[col] = str(D(value) * 10)
                    except ArithmeticError:
                        pass
            if unlinked and not old and kind == "ym_netting.xlsx" and row.get(1) == "j2":
                row[9] = "9906"  # same amount and date, deliberately wrong payment reference
            rows.append([row.get(i) for i in range(1, max(row, default=0)+1)])
        yield book(rows)


def run(market, files):
    return analyze_sku_reports(market, files)

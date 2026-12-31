import pytest

from tasks.native_finance.docs77 import parse77
from tasks.native_finance.xlsx import ReportError
from test_native_finance_sku_fixtures import book


SCOPE = ('wildberries', '7100', '2024-02-12/2024-02-18')


def _rows(market, store, period, sku):
    scope = ['Площадка', market, 'ID магазина', store, 'Период', period]
    key = ['№ накладной', 'Партия', 'SKU', 'Поставщик']
    a = ['Н-001', 'А-12', sku, 'Фабрика А']
    b = ['Н-002', 'Б-17', sku, 'Фабрика Б']
    note = [['Накладная'], scope.copy(),
            key + ['Цена за штуку, коп.', 'По накладной, шт.', 'Сумма товара, коп.',
                   'Доставка, коп.', 'Всего с доставкой, коп.'],
            a + [10000, 50, 500000, 25000, 525000],
            b + [10500, 50, 525000, 15000, 540000]]
    act = [['Акт приёмки'], scope.copy(),
           key + ['Принято, шт.', 'Недостача, шт.', 'Брак, шт.', 'Годных, шт.',
                  'Получено компенсации, коп.', 'Просрочка, дней'],
           b + [50, 0, 0, 50, 0, 0],
           a + [47, 3, 2, 45, 0, 3]]
    return note, act


def full77(market, store, period, sku):
    return [book(rows) for rows in _rows(market, store, period, sku)]


def test_pair77():
    pair = full77(*SCOPE, '00321')
    a, b = parse77(pair[::-1], *SCOPE, 4)
    assert a == dict(sku='00321', period=SCOPE[2], lot='А-12', supplier='Фабрика А',
                     price=10000, units=50, short=3, defects=2, freight=25000, credit=0,
                     delay=3, refs=['Файл 6, лист 1, строка 4', 'Файл 5, лист 1, строка 5'])
    assert b == dict(a, lot='Б-17', supplier='Фабрика Б', price=10500, short=0, defects=0,
                     freight=15000, delay=0, refs=['Файл 6, лист 1, строка 5', 'Файл 5, лист 1, строка 4'])
    assert parse77(pair, *SCOPE, 0)[0]['refs'][0] == 'Файл 1, лист 1, строка 4'
    for bad in (pair[:1], pair + pair, [pair[0]] * 2, [pair[1]] * 2):
        with pytest.raises(ReportError):
            parse77(bad, *SCOPE, 0)


@pytest.mark.parametrize('doc,row,col,value', [
    (1, 1, 1, 'ozon'), (0, 1, 3, '9999'), (1, 1, 5, '2024-02-05/2024-02-11'),
    (1, 4, 0, 'Н-003'), (1, 4, 1, 'A-12'), (1, 4, 2, '321'), (1, 4, 3, 'Фабрика Б'),
    (0, 3, 4, 10000.5), (0, 3, 5, 0), (0, 3, 6, 499999), (0, 3, 8, 525001),
    (1, 4, 4, 46), (1, 4, 5, -1), (1, 4, 6, 3), (1, 4, 7, 0),
    (1, 4, 8, 525001), (1, 4, 9, None),
])
def test_invalid77(doc, row, col, value):
    pair = _rows(*SCOPE, '00321')
    pair[doc][row][col] = value
    with pytest.raises(ReportError):
        parse77([book(r) for r in pair], *SCOPE, 0)


@pytest.mark.parametrize('index', [0, 1])
def test_duplicate_or_missing77(index):
    pair = _rows(*SCOPE, '00321')
    pair[index].append(pair[index][-1])
    with pytest.raises(ReportError):
        parse77([book(r) for r in pair], *SCOPE, 0)
    del pair[index][-2:]
    with pytest.raises(ReportError):
        parse77([book(r) for r in pair], *SCOPE, 0)

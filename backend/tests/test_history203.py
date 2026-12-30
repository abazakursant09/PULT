import pytest
from test_native_finance_sku_fixtures import book
from test_signals201 import month, read
from test_economy12 import wb_case, ym_case
from test_ym202 import _rows
from tasks.native_finance.xlsx import ReportError


def inventory(market, skip=0):
    if market == 'wildberries':
        days = [d for d in range(5,19) if d != skip]
        return [book([['ID магазина','7100'],['Артикул WB','Склад',*[f'{d:02}.02.2024' for d in days]],
                      [321,'Коледино',*[8 if d<12 else 12 for d in days]],
                      [321,'Казань',*[0 for d in days]]])]
    if market == 'yandex':
        rows = _rows()
        rows[2][3:5] = ['Остаток','Резерв']
        return [book([rows[0],['Дата остатков','2026-05-30'],*rows[2:]],rows)]
    sheets = [[['Остатки на складах Ozon'],['ID магазина','7100'],['Дата остатков',f'2026-10-{d:02}'],
               ['SKU','Название склада','Артикул','Название товара','Доступный к продаже товар','Резерв'],
               [42,'Склад А','X','Тест',10 if d<31 else 12,3],
               [42,'Склад Б','X','Тест',0,0]] for d in range(1,32) if d != skip]
    return [book(*sheets[:16]),book(*sheets[16:])]


def financial(market):
    return {'wildberries':wb_case,'ozon':lambda:[month('09','30',-18),month('10','31',-22)],
            'yandex':ym_case}[market]()


@pytest.mark.parametrize('market',['wildberries','ozon','yandex'])
def test_daily(market):
    docs = financial(market)
    stocks = inventory(market)
    view = read(market, docs+stocks)
    signals = view['signals']
    text = ' '.join(signals['turnover']['lines'])
    assert signals['turnover']['refs']
    assert read(market,stocks[::-1]+docs+[stocks[0]])['signals']['turnover']['lines']==signals['turnover']['lines']
    if market=='yandex':
        assert 'продажи в штуках' in text and 'Оборотов за период' not in text
    else:
        assert 'Оборотов за период' in text and ('10,00' if market=='wildberries' else '156,00') in text, text
        partial = read(market, docs+inventory(market,10))['signals']
        missing = ' '.join(partial['turnover']['lines'])
        assert 'Оборотов за период' not in missing and ('2024-02-10' if market=='wildberries' else '2026-10-10') in missing
        assert partial['shortage']['lines']==signals['shortage']['lines']
    assert view.get('comparison') == read(market,docs).get('comparison')


def test_unbound_snapshot():
    rows = [['SKU','Название склада','Доступный к продаже товар','Резерв'], [42,'А', 20,3]]
    with pytest.raises(ReportError,match='магазин'):
        read('ozon',financial('ozon')+[book(rows)])


def test_snapshot_cost_only_same_report():
    from tasks.native_finance.history203 import value_stock
    result = dict(lines=[], balances=[dict(sku='A',date='2026-05-31',units=3)])
    price = dict(sku='A',period='2026-05',revision='rev',price='8,33',pack='2')
    value_stock(result, 'rev', [dict(price,period='2026-04'),dict(price,revision='old'),dict(price,sku='B')])
    assert not result['lines']
    value_stock(result, 'rev', [price])
    assert '49,98' in result['lines'][0]

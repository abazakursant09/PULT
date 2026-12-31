import pytest

from tasks.native_finance.native_intake import _prepared_book
from tasks.native_finance.xlsx import read_xlsx, ReportError
from test_mass83 import _table, wb81, ym81, book
from test_history203 import read


def _ozon():
    return [book([[f'Период: с 01.{m}.2026 по 31.{m}.2026'], ['ID магазина', '7100'],
                  ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
                   'Сумма итого, руб.', 'SKU', 'Название товара', 'Количество'],
                  [m+'000001', f'2026-{m}-01', 'Продажи', 'Выручка', 200, 100001, 'Товар', 2],
                  [m+'000002', f'2026-{m}-01', 'Услуги доставки', 'Логистика', -10, 100001, 'Товар', None]])
            for m in ('07', '08')]


@pytest.mark.parametrize('market,make,headers', [
    ('ozon', _ozon, [2, 2]),
    ('wildberries', wb81, [0, 0, 0, 0]),
    ('yandex', ym81, [3, 1, 3, 1, 3, 3]),
])
def test_load(market, make, headers):
    clean = make()
    noisy = []
    for raw, index in zip(clean, headers, strict=True):
        rows = _table(raw)
        rows[index] = ['\ufeff  ' + v.replace(' ', '\xa0  ') + ' ' for v in rows[index]]
        changed = book(rows)
        noisy.append(changed)
        store = '910703' if market == 'yandex' else '7100'
        sheets, reviewed = _prepared_book(market, store, changed, (), None)
        assert not reviewed and sheets[0].rows == read_xlsx(raw)[0].rows
        assert read_xlsx(changed)[0].rows != sheets[0].rows
        with pytest.raises(ReportError, match='другой площадке'):
            _prepared_book('ozon' if market != 'ozon' else 'yandex', store, changed, (), None)
        with pytest.raises(ReportError, match='несколько'):
            _prepared_book(market, store, book(rows + [rows[index]]), (), None)
    expected, actual = read(market, clean), read(market, noisy)
    assert actual['intake']['periods'] == expected['intake']['periods']
    assert actual['native81'] == expected['native81']

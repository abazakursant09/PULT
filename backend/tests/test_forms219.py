import pytest

from forms219 import recognize
from test_mass85 import full85, book
from tasks.native_finance.xlsx import read_xlsx


@pytest.mark.parametrize('market,shapes', [
    ('ozon', ['accruals'] * 2),
    ('wildberries', ['summary', 'detail'] * 2),
    ('yandex', ['payments', 'orders'] * 2 + ['services'] * 2),
])
def test_financial_shapes(market, shapes):
    files = full85(market)
    for raw, shape in zip(files, shapes, strict=False):
        result = recognize(raw)
        assert (result.market, result.shape) == (market, shape)
        assert result.original == raw
        assert result.rows == tuple(read_xlsx(raw)[0].rows)
    assert len(files) >= len(shapes)
    assert all(recognize(raw) is None for raw in files[len(shapes):])


HEADER = ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
          'Сумма итого, руб.', 'SKU', 'Название товара', 'Количество']


def _rows(header):
    return [['Период: с 01.07.2026 по 31.07.2026'], ['ID магазина', '7100'],
            header, ['001', '2026-07-01', 'Продажи', 'Выручка', '-10.50',
                     '0001', 'Товар  с\xa0пробелом', 1]]


def test_header_only():
    rows = _rows(['\ufeff  ' + h.replace(' ', '\xa0  ') + ' ' for h in HEADER])
    raw = book(rows)
    original = tuple(read_xlsx(raw)[0].rows)
    result = recognize(raw)
    assert result.header_row == 3
    assert list(result.rows[2][1].values()) == HEADER
    assert result.rows[:2] == original[:2] and result.rows[3:] == original[3:]
    assert tuple(read_xlsx(result.original)[0].rows) == original


def test_ambiguous_or_unknown():
    for header in (HEADER[:-1], HEADER + [' SKU '], HEADER[::-1], HEADER[:-1] + ['SKU']):
        assert recognize(book(_rows(header))) is None
    assert recognize(book(_rows(HEADER) + [HEADER])) is None
    assert recognize(book(_rows(HEADER), _rows(HEADER))) is None

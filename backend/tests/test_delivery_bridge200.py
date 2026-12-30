"""Only generated XLSX, including explicit non-native comparison fields."""
import pytest
from test_native_finance_sku_fixtures import book
from tasks.native_finance.delivery_bridge200 import project
from tasks.native_finance.xlsx import read_xlsx


def _file(market, month, *, last=178, route='A-B', repeat=False, incomplete=False):
    amounts = [98, 99, 100, 102, 105, last]
    extra = ['Маршрут доставки', 'Тарифная группа доставки', 'Единиц в доставке',
             'Полная стоимость доставки подтверждена']
    day = f'2026-{month}-25'
    ozon = market == 'ozon'
    if ozon:
        start = [[f'Отчёт по начислениям за период с 01.{month}.2026 по 31.{month}.2026'],
                 ['ID магазина', '7100'],
                 ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
                  'Сумма итого, руб.', 'SKU', 'Номер отправления', *extra]]
    else:
        start = [['Месяц отчета', '2026-'+month], ['Без фильтров'], ['По дате оказания услуги'],
                 ['Информация о бизнесе/ID магазинов', 'Информация об услуге/Услуга',
                  'Информация об услуге/Дата оказания услуги', 'Информация об услуге/Стоимость услуги',
                  'Информация об услуге/Дата формирования акта', 'Номер заказа', 'Ваш SKU',
                  'ID доставки', *extra]]
    data = []
    for i, amount in enumerate(amounts):
        event = month + str(i if not repeat or i != 5 else 4)
        context = [route if i == 5 else 'A-B', 'standard-1', 1, 'Да']
        if ozon:
            row = ['L'+month+str(i), day, 'Услуги доставки', 'Доставка покупателю',
                   -amount, 42, 'P'+event]
        else:
            row = ['910703', 'Доставка', day, amount, day, '70'+event, 'test-sku', 'P'+event]
        data.append(row + ([] if incomplete else context))
    if incomplete:
        start[-1] = start[-1][:-4]
    footer = ['Итого', None, None, None, -sum(amounts)] if ozon else ['Итого', None, None, sum(amounts)]
    return book(start + data + [footer])


def _wb_files():
    files = []
    for doc, start, end, last in [('501', '2024-02-05', '2024-02-11', 110),
                                  ('502', '2024-02-12', '2024-02-18', 178)]:
        fees = [98, 99, 100, 102, 105, last]
        gross = len(fees) * 500
        files.append(book([
            ['Номер отчёта', 'Тип отчёта', 'Дата начала', 'Дата конца', 'Валюта', 'ID магазина',
             'Продажа', 'К перечислению за товар', 'Стоимость доставки', 'Стоимость хранения',
             'Стоимость обработки товара', 'Общая сумма штрафов', 'Итого к оплате', 'Прочие удержания/выплаты'],
            [doc, 'Основной', start, end, 'RUB', '7100', gross, gross, sum(fees), 0, 0, 0,
             gross - sum(fees), 0],
        ]))
        rows = [['Номер отчёта', 'Дата начала отчетного периода', 'Дата окончания отчетного периода',
                 'Тип отчёта', 'ID магазина', 'Валюта', 'Тип документа', 'Обоснование для оплаты',
                 'Код номенклатуры', 'К перечислению Продавцу за реализованный товар', 'Удержания',
                 'Виды логистики, штрафов и корректировок', 'RRD ID', 'Srid',
                 'Услуги по доставке товара покупателю', 'Количество', 'Дата продажи',
                 'Маршрут доставки', 'Тарифная группа доставки', 'Единиц в доставке',
                 'Полная стоимость доставки подтверждена']]
        prefix = [doc, start, end, 'Основной', '7100', 'RUB']
        for i, fee in enumerate(fees):
            srid = f'WB-{doc}-{i}'
            rows.append([*prefix, 'Продажа', 'Продажа', 321, 500, None, None,
                         f'{doc}1{i}', srid, None, 1, start])
            rows.append([*prefix, None, 'Логистика', 321, None, None, 'К клиенту при продаже',
                         f'{doc}2{i}', srid, fee, None, None, 'A-B', 'standard-1', 1, 'Да'])
        files.append(book(rows))
    return files


def example(market) -> list[bytes] | None:
    if market == 'wildberries':
        return _wb_files()
    if market in ('ozon', 'yandex'):
        return [_file(market, '07', last=110), _file(market, '08')]
    return None


def _run(market, files):
    books = {raw: read_xlsx(raw) for raw in files}
    return project(market, '7100' if market == 'ozon' else '910703', books, {})


@pytest.mark.parametrize('market', ['ozon', 'yandex'])
def test_bridge(market):
    files = example(market)
    out = _run(market, files)
    assert out['status'] == 'ok', out
    assert _run(market, files * 2) == out
    assert len(out['lines']) == 2
    assert 'P085' in out['lines'][1] and '+78,00 ₽' in out['lines'][1]
    assert out['refs'][0] == 'XLSX №2 · лист 1 · строка ' + ('9' if market == 'ozon' else '10')
    assert out['refs'][1].endswith('строка ' + ('6' if market == 'ozon' else '7'))
    assert 'не означает убыток' in out['lines'][0]
    assert len(_run(market, [_file(market, '08', last=149)])['lines']) == 1


@pytest.mark.parametrize('market', ['ozon', 'yandex'])
@pytest.mark.parametrize('opts, reason', [({'incomplete': True}, 'Маршрут доставки'),
                                         ({'route': 'A-C'}, '5 из 6'),
                                         ({'repeat': True}, 'Разные данные')])
def test_hold(market, opts, reason):
    out = _run(market, [_file(market, '08', **opts)])
    assert out['status'] == 'hold' and reason in out['lines'][0], out
    assert out['refs']


def test_repeated_operation_not_an_extra_peer():
    out = _run('ozon', [_file('ozon', '08', repeat=True, last=105)])
    assert out['status'] == 'hold' and '5 из 6' in out['lines'][0]


def test_wb_selfservice_order():
    from test_selfservice import read

    files = example('wildberries')
    for batch, index in [(files, 4), (files[::-1], 1)]:
        result = read('wildberries', batch)['insights']['delivery']
        assert result['status'] == 'ok', result
        assert len(result['lines']) == 2
        assert 'WB-502-5' in result['lines'][1] and '+78,00 ₽' in result['lines'][1]
        rows = dict(read_xlsx(batch[index - 1])[0].rows)
        for ref, line, amount in zip(result['refs'], (13, 7, 9), (178, 100, 102), strict=True):
            assert ref == f'XLSX №{index} · лист 1 · строка {line}'
            assert rows[line][15] == amount

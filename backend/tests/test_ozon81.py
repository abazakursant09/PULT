from tasks.native_finance.ozon81 import project81
from tasks.native_finance.xlsx import read_xlsx
from test_history203 import book, read


def _month(month, end, gross, extra=()):
    rows = [[f'Период: с 01.{month}.2026 по {end}.{month}.2026'], ['ID магазина', '7100'],
            ['ID начисления', 'Дата начисления', 'Группа услуг', 'Тип начисления',
             'Сумма итого, руб.', 'SKU', 'Название товара', 'Количество']]
    operations = [('Продажи', 'Выручка', gross, 5),
                  ('Вознаграждение Ozon', 'Комиссия за продажу', -30, None),
                  ('Услуги доставки', 'Логистика', -40, None),
                  ('Продвижение и реклама', 'Оплата за клик', -10, None), *extra]
    for i, (group, kind, value, qty) in enumerate(operations, 1):
        rows.append([month + str(i), f'2026-{month}-{i:02}', group, kind, value, 42, 'Тестовый товар', qty])
    return book(rows)


def full81() -> list[bytes]:
    return [_month('09', '30', 500), _month('10', '31', 600, [('Возвраты', 'Возврат выручки', -120, 1)])]


def test_read_two_windows():
    files = full81()
    view = read('ozon', files)
    books = {raw: read_xlsx(raw) for raw in files}
    rows = project81(view, books)
    assert view['native81'] == rows
    assert [r['period'] for r in rows] == view['intake']['periods'] == [
        '2026-09-01/2026-09-30', '2026-10-01/2026-10-31']
    assert [(r['sales'], r['qty'], r['refunds'], r['net']) for r in rows] == [
        (50000, 5, None, 42000), (60000, 5, 12000, 40000)]
    for r in rows:
        assert r['sku'] == '42' and r['name'] == 'Тестовый товар'
        assert r['logistics'] == 4000 and r['ads'] == 1000
        assert r['barcode'] is r['pack'] is r['stock'] is None
    assert project81(dict(view, positions75={1: 2, 2: 1}), dict(reversed(list(books.items())))) == rows
    assert project81(dict(view, positions75={1: 3, 2: 6}), books)[1]['refs'][0] == 'Файл 6, лист 1, строка 4'
    assert not project81(view, {**books, b'conflict': books[files[0]]})


def test_realization_metadata_not_added_to_net():
    files = full81()
    realization = book([
        ['Отчет о реализации № 55190 от 30.09.2026'],
        ['Реализация товаров за период с 01.09.2026 по 30.09.2026'], ['ID магазина', '7100'],
        ['№ п/п', 'Название товара', 'Артикул', 'SKU', 'Штрих-код товара', 'Реализовано',
         None, None, None, 'Возвращено клиентом'],
        [None] * 5 + ['Реализовано на сумму, руб.', None, None, None, 'Возвращено на сумму, руб.'],
        [1, 'Тестовый товар', 'A', 42, '0012345678905', 500, None, None, None, 0],
        [None] * 5 + [500, None, None, None, 0],
        [None, 'Итого реализовано (за вычетом возвратов) (руб.):', 500]])
    first, second = read('ozon', files + [realization])['native81']
    assert first['net'] == 42000 and first['barcode'] == '0012345678905'
    assert 'Файл 3, лист 1, строка 6' in first['refs']
    assert second['barcode'] is None

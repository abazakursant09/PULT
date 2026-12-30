"""Strict synthetic mass85 financial headers only; not financial admission."""
from dataclasses import dataclass, replace
import re

from .xlsx import ReportError, read_xlsx


_HEADERS = {
    (
        'Номер отчёта',
        'Тип отчёта',
        'Дата начала',
        'Дата конца',
        'Валюта',
        'ID магазина',
        'Продажа',
        'К перечислению за товар',
        'Стоимость доставки',
        'Стоимость хранения',
        'Стоимость обработки товара',
        'Общая сумма штрафов',
        'Итого к оплате',
        'Прочие удержания/выплаты',
    ): ('wildberries', 'summary', 1),
    (
        'Номер отчёта',
        'Дата начала отчетного периода',
        'Дата окончания отчетного периода',
        'Тип отчёта',
        'ID магазина',
        'Валюта',
        'Тип документа',
        'Обоснование для оплаты',
        'Код номенклатуры',
        'К перечислению Продавцу за реализованный товар',
        'Удержания',
        'Виды логистики, штрафов и корректировок',
        'Номер операции',
        'Srid',
        'Услуги по доставке товара покупателю',
        'Сумма, удержанная за начисленные баллы программы лояльности',
        'Стоимость участия в программе лояльности',
        'Компенсация скидки по программе лояльности',
        'RRD ID',
        'Количество',
        'Дата продажи',
        'Хранение',
        'Услуга по обработке товара',
        'Вайлдберриз реализовал Товар (Пр)',
    ): ('wildberries', 'detail', 1),
    (
        'ID транзакции',
        'ID магазинов',
        'Сумма транзакции',
        'Тип транзакции',
        'Дата транзакции',
        'Источник транзакции',
        'Номер заказа или отгрузки',
        'Ваш SKU',
        'Номер платежного поручения',
        'Дата платежного поручения',
    ): ('yandex', 'payments', 4),
    (
        'Номер заказа',
        'ID магазинов',
        'Ваш SKU',
        'Цена продажи (за шт.)',
        'Передано в доставку',
        'Платёж покупателя/Номер платежного поручения',
        'Платёж покупателя/Сумма платежа',
        'Платёж покупателя/Дата платежного поручения',
    ): ('yandex', 'orders', 2),
    (
        'Информация о бизнесе/ID магазинов',
        'Информация об услуге/Услуга',
        'Информация об услуге/Дата оказания услуги',
        'Информация об услуге/Стоимость услуги',
        'Информация об услуге/Дата формирования акта',
        'Номер заказа',
        'Ваш SKU',
    ): ('yandex', 'services', 4),
    (
        'ID начисления',
        'Дата начисления',
        'Группа услуг',
        'Тип начисления',
        'Сумма итого, руб.',
        'SKU',
        'Название товара',
        'Количество',
    ): ('ozon', 'accruals', 3),
}


@dataclass(frozen=True)
class Form219:
    market: str
    shape: str
    header_row: int
    original: bytes
    rows: tuple  # physical row number and copied, 1-based cell map


_SPACE = re.compile(r'[ \t\r\n\xa0\u202f]+')


def _clean(value):
    return _SPACE.sub(' ', value).strip(' \ufeff').casefold().replace('ё', 'е')


_LAYOUTS = {frozenset(map(_clean, header)): header for header in _HEADERS}
_AMOUNTS = {'summary': (13,), 'detail': (10, 11, 15), 'payments': (3,),
            'orders': (4, 7), 'services': (4,), 'accruals': (5,)}


def _amounts(shape, row):
    if shape != 'detail':
        return _AMOUNTS[shape]
    return {'продажа': (10,), 'возврат': (10,), 'логистика': (15,),
            'удержание': (11,)}.get(_clean(str(row.get(8, ''))), ())


def recognize(raw: bytes) -> Form219 | None:
    """Return a normalized single-sheet view or None; XLSX reader errors propagate."""
    return _match(raw, read_xlsx(raw))


def _match(raw, sheets, *, strict=False, market=None):
    if len(sheets) != 1:
        return None
    rows = []
    found = None
    permutation = None
    partial = False
    previous = 0
    for number, cells in sheets[0].rows:
        if number <= previous:
            return None
        previous = number
        copy = cells
        if len(cells) >= 5:
            key = tuple(_clean(cells[i]) if isinstance(cells[i], str) else '' for i in sorted(cells))
            labels = frozenset(key)
            layout = _LAYOUTS.get(labels)
            dense = not cells or min(cells) == 1 and max(cells) == len(cells)
            match = _HEADERS[layout] if layout and dense and len(labels) == len(key) else None
            if not match:
                for normalized, header in _LAYOUTS.items():
                    if len(labels.intersection(normalized)) < len(header)-2:
                        continue
                    expected, shape, _ = _HEADERS[header]
                    if strict and market and expected != market:
                        raise ReportError('Форма XLSX относится к другой площадке.')
                    if strict and any(_clean(header[i-1]) not in labels for i in _AMOUNTS[shape]):
                        raise ReportError('В финансовом заголовке нет обязательного столбца суммы.')
                    partial = True
                    if found:
                        if not strict:
                            return None
                        raise ReportError('В XLSX несколько финансовых заголовков. Разделите отчёты.')
                    if strict and (not dense or len(labels) != len(key) or '' in labels):
                        raise ReportError('Проверьте порядок, пропуски и повторы столбцов финансового отчёта.')
            if match:
                if (found or partial) and strict:
                    raise ReportError('В XLSX несколько финансовых заголовков. Разделите отчёты.')
                if strict and number != match[2]:
                    raise ReportError('Финансовый заголовок не на ожидаемой строке. Проверьте исходный XLSX.')
                if found or partial or number != match[2]:
                    return None
                found = match
                copy = dict(enumerate(layout, 1))
                positions = {_clean(label): i for i, label in enumerate(layout, 1)}
                permutation = {i: positions[label] for i, label in enumerate(key, 1)}
        if permutation and number > found[2]:
            # Map the entire column, never just its label. Keep preamble and physical row IDs.
            if not cells.keys() <= permutation.keys():
                if strict:
                    raise ReportError('В данных есть столбцы без заголовка. Проверьте исходный XLSX.')
                return None
            copy = dict(sorted((permutation[i], v) for i, v in cells.items()))
            if copy and any(copy.get(i) is None or not str(copy[i]).strip()
                            for i in _amounts(found[1], copy)):
                if strict:
                    raise ReportError(f'Строка {number}: нет обязательной суммы операции.')
                return None
            if found[1] == 'accruals' and isinstance(copy.get(2), str) and copy[2].strip():
                from .ozon import _booking_day
                try:
                    _booking_day(copy[2])
                except ReportError:
                    if strict:
                        raise ReportError('Дата начисления не соответствует столбцу. Проверьте порядок данных Ozon.') from None
                    return None
        rows.append((number, copy))
    if strict and found and previous <= found[2]:
        raise ReportError('После финансового заголовка нет строк отчёта.')
    if not found or previous <= found[2]:
        return None
    return Form219(*found, raw, tuple((i, dict(row)) for i, row in rows))


def prepare(market, raw, sheets):
    """Check every tab, preserving companion tabs and native multi-sheet layouts."""
    result = []
    known = {}
    for sheet in sheets:
        form = _match(raw, (sheet,), strict=True, market=market)
        if form is not None:
            if form.market != market:
                raise ReportError('Форма XLSX относится к другой площадке.')
            peers = known.setdefault(form.shape, [])
            if any(form.rows == rows for rows in peers):
                raise ReportError('Финансовый лист повторяется. Уберите копию листа.')
            peers.append(form.rows)
            sheet = replace(sheet, rows=form.rows)
        result.append(sheet)
    return tuple(result)

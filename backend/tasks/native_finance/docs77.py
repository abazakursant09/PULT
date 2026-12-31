"""Strict pair of synthetic delivery and acceptance registers, amounts in kopecks."""
from datetime import date
from decimal import Decimal

from .model import identifier
from .xlsx import ReportError, read_xlsx


_NOTE = 'Накладная'
_ACT = 'Акт приёмки'
_KEY = ('№ накладной', 'Партия', 'SKU', 'Поставщик')
_COLUMNS = {
    _NOTE: _KEY + ('Цена за штуку, коп.', 'По накладной, шт.', 'Сумма товара, коп.',
                   'Доставка, коп.', 'Всего с доставкой, коп.'),
    _ACT: _KEY + ('Принято, шт.', 'Недостача, шт.', 'Брак, шт.', 'Годных, шт.',
                  'Получено компенсации, коп.', 'Просрочка, дней'),
}
_MAX = 2**53 - 1


def _number(value, ref):
    if (not isinstance(value, Decimal) or not value.is_finite() or
            not 0 <= value <= _MAX or value != value.to_integral_value()):
        raise ReportError(f'{ref}: требуется целое неотрицательное число.')
    return int(value)


def _read(raw, index, scope):
    if not isinstance(raw, bytes):
        raise ReportError('Ожидается файл XLSX.')
    sheets = read_xlsx(raw)
    if len(sheets) != 1 or len(sheets[0].rows) < 4:
        raise ReportError(f'Файл {index}: нужен один заполненный лист.')
    title, context, header, *body = sheets[0].rows
    kind = title[1].get(1)
    if kind not in _COLUMNS or title != (1, {1: kind}):
        raise ReportError(f'Файл {index}: не распознана накладная или акт приёмки.')
    if context != (2, dict(enumerate(scope, 1))):
        raise ReportError(f'Файл {index}: проверьте площадку, магазин и период.')
    columns = _COLUMNS[kind]
    if header != (3, dict(enumerate(columns, 1))):
        raise ReportError(f'Файл {index}: проверьте заголовки и единицы измерения.')
    records = {}
    for number, cells in body:
        ref = f'Файл {index}, лист 1, строка {number}'
        if cells.keys() != header[1].keys():
            raise ReportError(f'{ref}: неполная строка или лишние поля.')
        key = tuple(identifier(cells[i]) for i in range(1, 5))
        if key in records:
            raise ReportError(f'{ref}: повтор строки партии.')
        records[key] = (tuple(_number(cells[i], ref) for i in range(5, len(columns)+1)), ref)
    return kind, records


def parse77(raws, market, store, period, offset):
    if not isinstance(raws, (list, tuple)) or len(raws) != 2 or type(offset) is not int or offset < 0:
        raise ReportError('Нужны два XLSX и корректное число предыдущих файлов.')
    if not all(isinstance(s, str) and s.strip() for s in (market, store, period)):
        raise ReportError('Укажите площадку, магазин и период.')
    try:
        start, end = map(date.fromisoformat, period.split('/'))
        if start > end or period != f'{start}/{end}':
            raise ValueError
    except ValueError:
        raise ReportError('Нужен диапазон дат периода ГГГГ-ММ-ДД/ГГГГ-ММ-ДД.') from None
    scope = ('Площадка', market, 'ID магазина', store, 'Период', period)
    docs = dict(_read(raw, i, scope) for i, raw in enumerate(raws, offset+1))
    if len(docs) != 2:
        raise ReportError('Нужны одна накладная и один акт приёмки.')
    if docs[_NOTE].keys() != docs[_ACT].keys():
        raise ReportError('В накладной и акте не совпали номер документа, партия, SKU или поставщик.')
    result = []
    for key, (note, ref) in docs[_NOTE].items():
        _, lot, sku, supplier = key
        act, evidence = docs[_ACT][key]
        price, units, goods, freight, total = note
        accepted, short, defects, good, credit, delay = act
        if not price or not units or price * units != goods or goods + freight != total:
            raise ReportError(f'{ref}: не сходятся цена, количество или сумма с доставкой.')
        if accepted + short != units or good + defects != accepted or not good:
            raise ReportError(f'{evidence}: проверьте недостачу, брак и количество годных.')
        if credit > total:
            raise ReportError(f'{evidence}: компенсация больше затрат на поставку.')
        result.append(dict(sku=sku, period=period, lot=lot, supplier=supplier,
                           price=price, units=units, short=short, defects=defects,
                           freight=freight, credit=credit, delay=delay, refs=[ref, evidence]))
    return result

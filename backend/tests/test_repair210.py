from tasks.native_finance.repair210 import repair


START, MID, END = '2026-04-01', '2026-04-02', '2026-04-03'


def _rows():
    return [dict(sku='A', warehouse=wh, date=day, available=qty, incoming=inc, reserved=1)
            for day, wh, qty, inc in [(START, 'А', 50, 60), (START, 'Б', 80, 90),
                                      (MID, 'А', 0, None), (MID, 'Б', 0, None),
                                      (END, 'А', 2, 1), (END, 'Б', 3, 5)]]


def test_only_closing_snapshot():
    rows = _rows()
    rows += [dict(rows[0], sku='B', warehouse='В'), dict(rows[0], date='2026-04-04')]
    assert repair(rows[::-1], START, END, 'A') == dict(
        stock=5, incoming=6, availableDays=2, missing=[], absent=[MID])


def test_earlier_gap_preserves_complete_close():
    assert repair(_rows()[1:], START, END, 'A') == dict(
        stock=5, incoming=6, availableDays=None, missing=[START], absent=[MID])


def test_no_fallback_to_previous_day():
    rows = _rows()
    for incomplete in (rows[:-1], rows[:-2], rows + [rows[-1]]):
        assert repair(incomplete, START, END, 'A') == dict(
            stock=None, incoming=None, availableDays=None, missing=[END], absent=[MID])


def test_zero_stock_and_unknown_incoming():
    rows = _rows()
    for value in (None, -1, True):
        rows[-1]['incoming'] = value
        result = repair(rows, START, END, 'A')
        assert result['stock'] == 5 and result['incoming'] is None
    assert repair(rows, START, MID, 'A')['stock'] == 0


def test_invalid_window():
    assert repair(_rows(), END, START, 'A') == dict(
        stock=None, incoming=None, availableDays=None, missing=[], absent=[])

import pytest

from tasks.native_finance.delay211 import delay


@pytest.mark.parametrize('end,promised,eta,expected', [
    ('2024-02-29', '2024-02-28', '2024-03-01', 2),
    ('2025-12-31', '2025-12-31', '2026-01-01', 1),
    ('2026-01-01', '2026-01-05', '2026-01-08', 3),
    ('2026-01-01', '2026-01-05', '2026-01-05', 0),
    ('2026-01-01', '2026-01-05', '2026-01-02', 0),
    ('2026-01-05', '2026-01-01', '2026-01-05', None),
    ('2026-01-05', '2026-01-01', '2026-01-04', None),
])
def test_calendar_delay(end, promised, eta, expected):
    assert delay(end, promised, eta) == expected


@pytest.mark.parametrize('position', [0, 1, 2])
@pytest.mark.parametrize('invalid', [
    None, 20260102, '', '2026-02-29', '20260102', '2026-W01-5',
    '02.01.2026', '2026-01-02T00:00:00', ' 2026-01-02',
])
def test_requires_iso_calendar_dates(position, invalid):
    args = ['2026-01-01', '2026-01-02', '2026-01-03']
    args[position] = invalid
    assert delay(*args) is None

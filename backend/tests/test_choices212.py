from tasks.native_finance.choices212 import choices
from tasks.native_finance.express211 import express


def transfer(**changes):
    return dict(dict(kind='move', donor='A', label='Из A', fee=20,
                     net=80, qty=1, eta='2026-03-02'), **changes)


def test_all_profitable_offers_including_cheaper_and_distinct_donors():
    fast = dict(express(4, 1, 2, 100, 50), fee=50, eta='2026-03-03')
    risk = dict(units=4, express=fast)
    a = transfer()
    b = transfer(donor='B', label='Из B')
    cheap = transfer(fee=0, net=30)
    result = choices(risk, [a, b, cheap, a.copy(), transfer(label='Повтор')])
    assert result[0] == dict(kind='fast', qty=2, fee=50, net=150,
                             eta='2026-03-03', label='Ускорить поставку')
    assert result[1:] == [a, b, cheap]
    assert 'qty' not in fast and 'saved' not in result[0]


def test_wait_is_implicit():
    risk = dict(units=2, express=dict(saved=1, fee=100, net=0, worth=False, eta='2026-03-01'))
    assert choices(risk, [transfer(net=0), transfer(net=-1)]) == []
    for missing in (None, {}, dict(reason='Нет данных'), dict(units=0)):
        assert choices(missing, [transfer()]) == []


def test_bad_option_does_not_hide_valid_one():
    bad = [transfer(fee=-1), transfer(net=True), transfer(qty=0), transfer(qty=3),
           transfer(donor=' '), transfer(eta='2026-02-29'), transfer(kind='fast')]
    assert choices(dict(units=2), bad + [transfer()]) == [transfer()]
